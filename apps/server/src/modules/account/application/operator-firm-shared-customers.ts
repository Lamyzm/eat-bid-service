/**
 * @module 책임: 업체 한 곳 화면의 `우리 고객`과 함께 넣은 고객 판·공고 목록을 묶는 use case를 소유한다(admin-ia spec §1.4·§3, #712).
 *
 * 세는 고객·쌍 조건·순서는 고객 화면 판(`OperatorSharedCustomers`)과 같은 판정을 그대로 쓴다. 다른 점은 하나다 — 그 업체의 `우리 고객`은 상대에서
 * 모두 빠진다. 그 고객 자신의 사업장이 곧 이 업체라, 남겨 두면 업체가 자기 고객과 함께 넣었다고 센다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { SharedAttemptRecord, SharedCustomerReader } from "../../procurement/application/shared-customer-reader";
import { AccountDependencyUnavailable } from "./account-repository";
import type { OperatorCustomerNameRecord } from "./operator-customer-reader";
import type { OperatorFirmCustomerRecord, OperatorFirmCustomerSource } from "./operator-firm-sales";
import {
  byWeight,
  type Counted,
  counterpartFirms,
  type OperatorSharedCustomers,
  type SharedCounterpartView,
  type SharedUncountableView,
  type SharedWindowView,
  windowOf,
} from "./operator-shared-customers";
import type { OperatorTaskReader } from "./operator-task-reader";

const KST = "Asia/Seoul";

export interface FirmSharedBoardView {
  readonly window: SharedWindowView;
  readonly attemptCount: number;
  readonly counterparts: readonly SharedCounterpartView[];
  readonly counterpartCount: number;
  readonly uncountableCounterparts: readonly SharedUncountableView[];
  readonly uncountableCount: number;
}

export class OperatorFirmNotCounted {
  readonly code = "NOT_FOUND" as const;
}

export class OperatorFirmSharedCustomers implements OperatorFirmCustomerSource {
  constructor(
    private readonly shared: OperatorSharedCustomers,
    private readonly reader: SharedCustomerReader,
    private readonly tasks: OperatorTaskReader,
    private readonly clock: Clock,
    private readonly counterpartLimit: number,
  ) {}

  async ourCustomers(supplierPartyId: bigint, asOf: Temporal.Instant, limit: number): Promise<{
    readonly customers: readonly OperatorFirmCustomerRecord[];
    readonly count: number;
  }> {
    const { counted, endsAt } = await this.shared.countedWithEnds(asOf);
    const firm = (await this.tasks.describeFirms([supplierPartyId], [...counted.keys()], limit)).get(supplierPartyId);
    if (firm === undefined) return { customers: [], count: 0 };
    return {
      customers: firm.ourCustomers.map((ours) => ({
        workspaceId: ours.workspaceId,
        name: ours.name,
        standing: counted.get(ours.workspaceId) ?? "new",
        endsAt: endsAt.get(ours.workspaceId) ?? null,
      })),
      count: firm.ourCustomerCount,
    };
  }

  /** 업체 한 곳의 판이다. 업체가 없으면 null이다. */
  board(supplierPartyId: bigint): Effect.Effect<FirmSharedBoardView | null, AccountDependencyUnavailable> {
    return Effect.tryPromise({
      try: async () => {
        const asOf = this.clock.now();
        const { window, view } = windowOf(asOf);
        const counterparts = await this.counterpartsOf(supplierPartyId, asOf);
        const comparison = await this.reader.compareFirm({
          supplierPartyId,
          counterpartWorkspaceIds: [...counterparts.keys()],
          window,
        });
        if (comparison === null) return null;
        const names = await this.namesOf(comparison.businesses.map((business) => business.workspaceId));
        const businesses = new Map(comparison.businesses.map((business) => [business.registeredBusinessId, business]));
        const ranked = comparison.pairs.flatMap((pair): SharedCounterpartView[] => {
          const counterpart = businesses.get(pair.counterpartBusinessId);
          const standing = counterpart === undefined ? undefined : counterparts.get(counterpart.workspaceId);
          if (counterpart?.basis == null || standing === undefined) return [];
          return [{
            workspaceId: counterpart.workspaceId,
            name: names(counterpart.workspaceId),
            standing,
            registeredBusinessId: counterpart.registeredBusinessId,
            businessNumber: counterpart.businessNumber,
            label: counterpart.label,
            sharedCount: pair.sharedCount,
            ownAttemptCount: comparison.attemptCount,
            counterpartAttemptCount: counterpart.attemptCount,
            ownBasis: "bids",
            counterpartBasis: counterpart.basis,
            lastSharedOn: pair.lastSharedAt.toZonedDateTimeISO(KST).toPlainDate(),
          }];
        }).sort(byWeight);
        // 업체 쪽 투찰이 없으면 셀 상대가 없다 — 셀 수 없는 상대를 늘어놓지 않는다.
        const uncountable = comparison.attemptCount === 0
          ? []
          : comparison.businesses.filter((business) => business.basis === null && counterparts.has(business.workspaceId));
        const firms = counterpartFirms(ranked, uncountable, this.counterpartLimit);
        return {
          window: view,
          attemptCount: comparison.attemptCount,
          counterparts: firms.counted.rows,
          counterpartCount: firms.counted.count,
          uncountableCounterparts: firms.uncountable.rows.map((business) => ({
            workspaceId: business.workspaceId,
            name: names(business.workspaceId),
            standing: counterparts.get(business.workspaceId) ?? "new",
            registeredBusinessId: business.registeredBusinessId,
            businessNumber: business.businessNumber,
          })),
          uncountableCount: firms.uncountable.count,
        };
      },
      catch: (cause) => new AccountDependencyUnavailable(cause),
    });
  }

  /**
   * 업체와 상대 고객이 함께 넣은 공고다. 상대가 세는 고객이 아니거나 그 업체의 우리 고객이면 판에 나오지 않는 상대라 `OperatorFirmNotCounted`다.
   * 업체가 없으면 null이다.
   */
  attempts(input: {
    readonly supplierPartyId: bigint;
    readonly counterpartWorkspaceId: bigint;
    readonly limit: number;
  }): Effect.Effect<
    | { readonly window: SharedWindowView; readonly byArea: boolean; readonly total: number; readonly rows: readonly SharedAttemptRecord[] }
    | OperatorFirmNotCounted
    | null,
    AccountDependencyUnavailable
  > {
    return Effect.tryPromise({
      try: async () => {
        const asOf = this.clock.now();
        const { window, view } = windowOf(asOf);
        const counterparts = await this.counterpartsOf(input.supplierPartyId, asOf);
        if (!counterparts.has(input.counterpartWorkspaceId)) return new OperatorFirmNotCounted();
        const comparison = await this.reader.compareFirm({
          supplierPartyId: input.supplierPartyId,
          counterpartWorkspaceIds: [input.counterpartWorkspaceId],
          window,
        });
        if (comparison === null) return null;
        const found = await this.reader.firmAttempts({
          supplierPartyId: input.supplierPartyId,
          counterpartWorkspaceId: input.counterpartWorkspaceId,
          window,
          limit: input.limit,
        });
        return {
          window: view,
          byArea: comparison.businesses.some((business) => business.basis === "areas"),
          ...found,
        };
      },
      catch: (cause) => new AccountDependencyUnavailable(cause),
    });
  }

  /** 세는 고객에서 그 업체의 우리 고객을 뺀 상대 집합이다. */
  private async counterpartsOf(supplierPartyId: bigint, asOf: Temporal.Instant): Promise<Counted> {
    const counted = await this.shared.counted(asOf);
    const firm = (await this.tasks.describeFirms([supplierPartyId], [...counted.keys()], Number.MAX_SAFE_INTEGER)).get(supplierPartyId);
    const ours = new Set(firm?.ourCustomers.map((customer) => customer.workspaceId) ?? []);
    return new Map([...counted].filter(([workspaceId]) => !ours.has(workspaceId)));
  }

  private async namesOf(workspaceIds: readonly bigint[]): Promise<(workspaceId: bigint) => OperatorCustomerNameRecord> {
    const ids = [...new Set(workspaceIds)];
    const described = ids.length === 0 ? new Map() : await this.tasks.describeCustomers(ids);
    return (id) => described.get(id)?.name ?? { kind: "unnamed" };
  }
}
