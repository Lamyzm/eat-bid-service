/**
 * @module 책임: 지난 1년 넣은 공고 요약 — 요청 계정의 고른 사업장들이 넣은 공고를 지역·품목으로 센 사업장마다의 수와 합친 수 — 을 소유 판정과 함께
 * 읽고, 수를 못 낸 사업장의 까닭을 정하는 use case를 소유한다(#1325).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { partiesOf, selectMyLedgerBusinesses } from "../../application/my-auction-ledger";
import { kstDate, kstDateOf, kstDayAfter } from "../../domain/kst-day";
import type { BidHistoryReader, BidHistoryTallies, BidHistoryTallyRecord } from "./bid-history-reader";

/**
 * 거슬러 세는 달 수다. 참가제한지역 회차 mart가 싣는 기간(dataplane `mart/eligibility_round_summary.py`의 `ROW_PERIOD_MONTHS`)과 같아야 한다. 이 값만
 * 늘리면 오래된 공고의 지역이 모두 "모름"으로 세어진다.
 */
export const BID_HISTORY_MONTHS = 12;
export const BID_HISTORY_CALCULATION_VERSION = "bid-history-1";

/** 수를 냈거나, 못 낸 까닭이다. 갈래의 뜻은 공개 계약 `BidHistoryState`가 소유한다. */
export type BidHistoryOutcome =
  | { readonly state: "counted"; readonly tally: BidHistoryTallyRecord }
  | { readonly state: "no-bids" | "not-linked" | "not-computed" };

export interface MyBidHistorySummaryRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly window: { readonly openedFrom: Temporal.Instant; readonly openedBefore: Temporal.Instant };
  readonly total: BidHistoryOutcome;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly outcome: BidHistoryOutcome }[];
  readonly firmRoundLineage: MartBuildLineage | null;
  readonly eligibilityRoundLineage: MartBuildLineage | null;
  readonly roundSummaryLineage: MartBuildLineage | null;
}

/**
 * 시작은 KST 오늘에서 열두 달 거슬러 간 날의 다음 날 0시다. 참가제한지역 회차 mart가 기준일에서 열두 달 전 날짜보다 **뒤**의 줄만 싣는 것과 같은
 * 경계다. 하루 더 앞에서 시작하면 그날 공고의 지역이 늘 "모름"이 된다.
 */
export function bidHistoryWindow(asOf: Temporal.Instant): MyBidHistorySummaryRecord["window"] {
  const dayBefore = Temporal.PlainDate.from(kstDateOf(asOf)).subtract({ months: BID_HISTORY_MONTHS });
  return { openedFrom: kstDayAfter(kstDate(dayBefore.toString())), openedBefore: asOf };
}

/** 원본 업체로 이어진 범위의 갈래다. 이어지지 않은 범위는 mart가 준비되어도 기록을 알 수 없어 부르는 쪽이 `not-linked`로 먼저 가른다. */
function linkedOutcome(
  tallies: BidHistoryTallies | null,
  pick: (tallies: BidHistoryTallies) => BidHistoryTallyRecord | null | undefined,
): BidHistoryOutcome {
  if (tallies === null) return { state: "not-computed" };
  const tally = pick(tallies) ?? null;
  return tally === null ? { state: "no-bids" } : { state: "counted", tally };
}

export class SummarizeMyBidHistory {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly history: BidHistoryReader,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Effect.Effect<
    MyBidHistorySummaryRecord,
    ProcurementDependencyUnavailable | RegisteredBusinessForbidden
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Promise<MyBidHistorySummaryRecord> {
    const asOf = this.clock.now();
    const window = bidHistoryWindow(asOf);
    return this.snapshot.run(async (handle) => {
      // 소유 판정을 사실 조회보다 먼저 한다. 남의 사업장 id면 403이고 기록 유무가 응답으로 새지 않는다.
      const selected = await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, input.businessIds);
      const supplierPartyIds = partiesOf(selected);
      const { tallies, ...lineages } = await this.history.tally(handle, { supplierPartyIds, ...window });
      return {
        asOf,
        calculationVersion: BID_HISTORY_CALCULATION_VERSION,
        window,
        total: supplierPartyIds.length === 0 ? { state: "not-linked" } : linkedOutcome(tallies, (known) => known.total),
        businesses: selected.map(({ registeredBusinessId, supplierPartyId }) => ({
          registeredBusinessId,
          outcome: supplierPartyId === null
            ? { state: "not-linked" }
            : linkedOutcome(tallies, (known) => known.bySupplierParty.get(supplierPartyId)),
        })),
        ...lineages,
      };
    });
  }
}
