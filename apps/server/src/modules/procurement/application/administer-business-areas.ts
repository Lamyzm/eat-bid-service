/**
 * @module 책임: 운영자가 고객 사업장의 넣을 공고 지역(eaT 참가제한지역)을 보고·통째로 바꾸고, 지역을 모르는 사업장을 할 일로 읽는 use case와
 * 그 쓰기 port를 소유한다(#482, ADR 0089 기록 #419).
 *
 * 지역의 출처 판정(지난 투찰 → 운영자 → 모름)은 넣을 공고 목록이 쓰는 `BusinessAreaReader`와 같은 창·같은 SQL에서 온다. 운영자 화면과
 * 고객 목록이 서로 다른 규칙으로 "지역 모름"을 세면 운영자가 정했다고 본 사업장의 목록이 여전히 비어 있게 된다. 인가는 controller의
 * OperatorGuard가 진다.
 */
import { Effect } from "effect";
import type { Clock, Temporal } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import type { BusinessAreaReader, BusinessAreaRecord, BusinessAreaWindow } from "./business-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { businessAreaWindowOf } from "./get-my-bid-board";

/** 고객이 없거나 경로의 사업장이 그 고객의 지금 등록이 아니다. 다른 고객의 등록 id로 엉뚱한 계정을 바꾸지 않게 404로 닫는다. */
export class BusinessAreaTargetNotFound extends Error {
  constructor(readonly target: "workspace" | "registered-business", readonly id: bigint) {
    super(`${target} ${id} was not found`);
    this.name = "BusinessAreaTargetNotFound";
  }
}

/** 받은 code value id 가운데 eaT 참가제한지역 체계가 아닌 것이 있다. 다른 체계 코드를 지역으로 저장하지 않는다(AGENTS 6). */
export class NotEligibilityArea extends Error {
  constructor(readonly codeValueIds: readonly bigint[]) {
    super(`code values are not eligibility areas: ${codeValueIds.join(",")}`);
    this.name = "NotEligibilityArea";
  }
}

export type UnsetBusinessSupplier = "linked" | "unobserved" | "conflict";

export interface UnsetBusinessRecord {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  readonly businessNumber: string;
  readonly registeredAt: Temporal.Instant;
  /** eaT 명단에 가장 최근 오른 상호다. 업체가 하나로 이어지지 않았거나 이름이 없으면 null이다. */
  readonly label: string | null;
  readonly supplier: UnsetBusinessSupplier;
}

export type ReplaceBusinessAreasResult =
  | { readonly kind: "replaced" }
  | { readonly kind: "business-not-found" }
  | { readonly kind: "not-eligibility-area"; readonly codeValueIds: readonly bigint[] };

export interface BusinessAreaStore {
  workspaceExists(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean>;
  /**
   * 그 계정의 지금 등록 하나에 운영자 지역을 통째로 바꾼다. 등록 줄을 잠근 뒤 지우고 넣는다 — 두 운영자가 동시에 바꾸면 나중 것이
   * 이긴다. 체계가 다른 id가 하나라도 있으면 아무것도 쓰지 않고 그 id를 돌려준다.
   */
  replace(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly registeredBusinessId: bigint;
    readonly codeValueIds: readonly bigint[];
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<ReplaceBusinessAreasResult>;
  /**
   * 지금 등록 가운데 창 안 투찰도 운영자 지역도 없는 등록이다. `workspaceIds`가 있으면 그 계정의 등록만 본다(할 일은 이용권이 살아 있거나
   * 새 고객인 계정만, spec §3). 등록 이른 순으로 `offset`부터 `limit`줄을 주고, `count`는 자르기 전 전체 수다.
   */
  listUnset(transaction: TransactionHandle, window: BusinessAreaWindow, scope: {
    readonly workspaceIds: readonly bigint[] | null;
    readonly offset: number;
    readonly limit: number;
  }): Promise<{
    readonly items: readonly UnsetBusinessRecord[];
    readonly count: number;
  }>;
}

export interface BusinessAreasView {
  readonly workspaceId: bigint;
  readonly businesses: readonly BusinessAreaRecord[];
  readonly asOf: Temporal.Instant;
}

export interface UnsetBusinessesView {
  readonly items: readonly UnsetBusinessRecord[];
  readonly truncated: boolean;
  readonly asOf: Temporal.Instant;
}

type Failure = ProcurementDependencyUnavailable | BusinessAreaTargetNotFound;

export class AdministerBusinessAreas {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly store: BusinessAreaStore,
    private readonly reader: BusinessAreaReader,
    private readonly clock: Clock,
  ) {}

  get(workspaceId: bigint): Effect.Effect<BusinessAreasView, Failure> {
    return this.attempt(async () => {
      const exists = await this.unitOfWork.run((transaction) => this.store.workspaceExists(transaction, workspaceId));
      if (!exists) return null;
      return await this.readView(workspaceId);
    }).pipe(Effect.flatMap((view) => view === null
      ? Effect.fail(new BusinessAreaTargetNotFound("workspace", workspaceId))
      : Effect.succeed(view)));
  }

  /**
   * 바꾼 뒤 그 고객의 지역을 다시 읽어 돌려준다. 지난 투찰이 있는 사업장은 바꿔도 출처가 `past-bids`로 남는다 — 화면이 그 사실을 그대로
   * 그리게 한다. 같은 id는 하나로 접는다.
   */
  set(input: {
    readonly workspaceId: bigint;
    readonly registeredBusinessId: bigint;
    readonly codeValueIds: readonly bigint[];
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<BusinessAreasView, Failure | NotEligibilityArea> {
    const codeValueIds = [...new Set(input.codeValueIds)].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
    return this.attempt(() => this.unitOfWork.run((transaction) => this.store.replace(transaction, {
      ...input,
      codeValueIds,
      at: this.clock.now(),
    }))).pipe(Effect.flatMap((result): Effect.Effect<BusinessAreasView, Failure | NotEligibilityArea> => {
      if (result.kind === "business-not-found") {
        return Effect.fail(new BusinessAreaTargetNotFound("registered-business", input.registeredBusinessId));
      }
      if (result.kind === "not-eligibility-area") return Effect.fail(new NotEligibilityArea(result.codeValueIds));
      return this.attempt(() => this.readView(input.workspaceId));
    }));
  }

  /** 고객 목록 위 지역 띠의 옛 읽기다. 할 일 묶음이 대신하며, 배포 중 옛 화면을 위해 모든 계정을 보는 꼴로 남긴다. */
  listUnset(limit: number): Effect.Effect<UnsetBusinessesView, ProcurementDependencyUnavailable> {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.unitOfWork.run((transaction) =>
        this.store.listUnset(transaction, businessAreaWindowOf(asOf), { workspaceIds: null, offset: 0, limit })),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    }).pipe(Effect.map((found) => ({ items: found.items, truncated: found.count > limit, asOf })));
  }

  /**
   * 할 일 `지역 정할 사업장` 묶음이다(spec §3). 판정은 넣을 공고 목록과 같은 지역 읽기이고, 대상 계정 집합은 할 일 use case가
   * 새 고객·이용권 판정에서 넘긴다. 실패는 호출한 use case가 자기 의존성 실패로 닫는다.
   */
  async unsetForTasks(input: {
    readonly workspaceIds: readonly bigint[];
    readonly asOf: Temporal.Instant;
    readonly page: { readonly offset: number; readonly limit: number };
  }): Promise<{ readonly count: number; readonly rows: readonly UnsetBusinessRecord[] }> {
    if (input.workspaceIds.length === 0) return { count: 0, rows: [] };
    const found = await this.unitOfWork.run((transaction) => this.store.listUnset(transaction, businessAreaWindowOf(input.asOf), {
      workspaceIds: input.workspaceIds,
      offset: input.page.offset,
      limit: input.page.limit,
    }));
    return { count: found.count, rows: found.items };
  }

  private async readView(workspaceId: bigint): Promise<BusinessAreasView> {
    const asOf = this.clock.now();
    return { workspaceId, businesses: await this.reader.read(workspaceId, businessAreaWindowOf(asOf)), asOf };
  }

  private attempt<A>(work: () => Promise<A>): Effect.Effect<A, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({ try: work, catch: (cause) => new ProcurementDependencyUnavailable(cause) });
  }
}
