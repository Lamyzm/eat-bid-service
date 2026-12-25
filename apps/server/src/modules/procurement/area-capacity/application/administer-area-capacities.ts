/** @module 책임: 운영자가 지역마다 받을 고객 사업장 수를 보고 바꾸는 use case와 그 실패 타입을 소유한다(ADR 0146 결정 6). */
import { Effect } from "effect";
import { maxAreaCapacityChanges } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { capacityInUse, DEFAULT_AREA_CAPACITY } from "../domain/area-capacity";
import type { AreaCapacityChangeRecord, AreaCapacityRecord, AreaCapacityStore } from "./area-capacity-store";

export interface AreaCapacitiesView {
  readonly defaultCapacity: number;
  readonly items: readonly AreaCapacityRecord[];
  readonly changes: readonly AreaCapacityChangeRecord[];
  readonly asOf: Temporal.Instant;
}

/**
 * 경로의 코드가 자리를 세는 eaT 참가제한지역이 아니다. 공고지역·행정구역 코드로 받을 수를 저장하지 않는다(AGENTS 6). 시군구로 나누는 시도의 `전체`
 * 코드에는 고객 사업장이 들지 않으므로(ADR 0146 결정 7) 받을 수도 정하지 않는다.
 */
export class AreaCapacityTargetNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Area capacity target is not a counted eligibility area");
    this.name = "AreaCapacityTargetNotFound";
  }
}

export class AdministerAreaCapacities {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly unitOfWork: UnitOfWork,
    private readonly store: AreaCapacityStore,
    private readonly clock: Clock,
  ) {}

  list(): Effect.Effect<AreaCapacitiesView, ProcurementDependencyUnavailable> {
    const asOf = this.clock.now();
    return this.attempt(() => this.snapshot.run((transaction) => this.view(transaction, asOf)));
  }

  /**
   * 지금 쓰는 수와 같으면 줄을 더하지 않는다. 정한 적이 없는 지역에 기본값을 저장하는 요청도 바뀌는 것이 없으므로 줄이 없다. 이 수는 이용권
   * 발급도 등록도 막지 않는다(PDR-0044 결정 4).
   */
  set(input: {
    readonly codeValueId: bigint;
    readonly capacity: number;
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<AreaCapacitiesView, ProcurementDependencyUnavailable | AreaCapacityTargetNotFound> {
    const at = this.clock.now();
    return this.attempt(() => this.unitOfWork.run(async (transaction) => {
      if (!await this.store.lockArea(transaction, input.codeValueId)) return null;
      const current = capacityInUse(await this.store.decidedCapacity(transaction, input.codeValueId));
      if (current !== input.capacity) await this.store.append(transaction, { ...input, at });
      return await this.view(transaction, at);
    })).pipe(Effect.flatMap((view) => view === null ? Effect.fail(new AreaCapacityTargetNotFound()) : Effect.succeed(view)));
  }

  private async view(transaction: TransactionHandle, asOf: Temporal.Instant): Promise<AreaCapacitiesView> {
    return {
      defaultCapacity: DEFAULT_AREA_CAPACITY,
      items: await this.store.decided(transaction),
      changes: await this.store.changes(transaction, maxAreaCapacityChanges),
      asOf,
    };
  }

  private attempt<A>(work: () => Promise<A>): Effect.Effect<A, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({ try: work, catch: (cause) => new ProcurementDependencyUnavailable(cause) });
  }
}
