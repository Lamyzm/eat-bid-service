/** @module 책임: 운영자가 계정의 사업장 칸 수를 보고 바꾸는 use case와 그 실패 타입을 소유한다(ADR 0146 결정 3). */
import { Effect } from "effect";
import { maxBusinessSlotChanges } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { BusinessSlotChangeRecord, BusinessSlotStore } from "./business-slot-store";

export interface BusinessSlotsView {
  readonly workspaceId: bigint;
  /** null이면 운영자가 정한 적이 없는 계정이다. */
  readonly slots: number | null;
  readonly activeBusinessCount: number;
  readonly changes: readonly BusinessSlotChangeRecord[];
  readonly asOf: Temporal.Instant;
}

export class BusinessSlotsUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Business slot store is unavailable", { cause });
    this.name = "BusinessSlotsUnavailable";
  }
}

export class BusinessSlotsWorkspaceNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Business slots workspace not found");
    this.name = "BusinessSlotsWorkspaceNotFound";
  }
}

type Failure = BusinessSlotsUnavailable | BusinessSlotsWorkspaceNotFound;

export class AdministerBusinessSlots {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly unitOfWork: UnitOfWork,
    private readonly store: BusinessSlotStore,
    private readonly clock: Clock,
  ) {}

  get(workspaceId: bigint): Effect.Effect<BusinessSlotsView, Failure> {
    const asOf = this.clock.now();
    return this.found(() => this.snapshot.run(async (transaction) =>
      await this.store.workspaceExists(transaction, workspaceId) ? await this.view(transaction, workspaceId, asOf) : null));
  }

  /** 지금과 같은 수면 줄을 더하지 않는다. 등록된 사업장 수보다 적은 수도 받는다 — 칸 수는 등록도 값도 막지 않는다(PDR-0044 결정 2). */
  set(input: {
    readonly workspaceId: bigint;
    readonly slots: number;
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<BusinessSlotsView, Failure> {
    const at = this.clock.now();
    return this.found(() => this.unitOfWork.run(async (transaction) => {
      if (!await this.store.lockWorkspace(transaction, input.workspaceId)) return null;
      const { slots } = await this.store.standing(transaction, input.workspaceId);
      if (slots !== input.slots) await this.store.append(transaction, { ...input, at });
      return await this.view(transaction, input.workspaceId, at);
    }));
  }

  private async view(transaction: TransactionHandle, workspaceId: bigint, asOf: Temporal.Instant): Promise<BusinessSlotsView> {
    const standing = await this.store.standing(transaction, workspaceId);
    return { workspaceId, ...standing, changes: await this.store.changes(transaction, workspaceId, maxBusinessSlotChanges), asOf };
  }

  private found(work: () => Promise<BusinessSlotsView | null>): Effect.Effect<BusinessSlotsView, Failure> {
    return Effect.tryPromise({ try: work, catch: (cause) => new BusinessSlotsUnavailable(cause) }).pipe(
      Effect.flatMap((view) => view === null ? Effect.fail(new BusinessSlotsWorkspaceNotFound()) : Effect.succeed(view)),
    );
  }
}
