/**
 * @module 책임: 개찰 하루에 요청 계정의 사업장이 넣은 공고마다 넣은 값·결과·다시 계산한 eatbid 값을 모으고, 명단이 공개되지 않은 공고를 빼는 경계를
 * 소유한다(ADR 0134 결정 3·5). 줄 하나의 셈은 결과 화면 장부의 것이다 — 따로 세면 같은 공고가 두 화면에서 다른 값이 된다. 하한미달 여부만 하루
 * 그림·명단과 같이 원 금액으로 판정한다(PDR-0040 결정 12).
 */
import type { Clock, Money, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "../../application/auction-ledger-reader";
import {
  REPLAY_NOT_COMPUTED,
  replayKey,
  type LedgerReplay,
  type ReplayValuesRecord,
} from "../../application/auction-ledger-replay";
import { AUCTION_LEDGER_CALCULATION_VERSION, belowFloorAmount, ledgerRowFacts, type LedgerOwnBid } from "../../application/auction-ledger-row";
import { representativeOf } from "../../application/auction-representative";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { partiesOf, selectMyLedgerBusinesses } from "../../application/my-auction-ledger";
import type { MyAuctionLedgerReader } from "../../application/my-auction-ledger-reader";
import { myAuctionLedgerResultOf, type MyAuctionLedgerResult } from "../../application/my-auction-ledger-result";
import type { KstDate } from "../../domain/kst-day";
import { rosterPublished } from "../../shared/roster-publication/application/roster-publication";
import { type AccountReplayValues, splitCalculationVersion } from "../../shared/value-split/application/account-replay-values";
import { OpeningDayNotOnCalendar, openingDayWindow, type OpeningDayWindow } from "./opening-day-window";
import type { OwnSubmissionReader, OwnSubmissionRecord } from "./own-submission-reader";

/**
 * 하한미달을 원 금액으로 다시 판정하는 규칙과 대표를 고르는 규칙의 판이다. 장부(`include=replay`)와 답이 갈리는 줄이 있어 장부의 판을 그대로 쓰지 않는다.
 * 나머지 칸은 장부의 셈이라 그 판을 뒤에 붙인다 — 장부가 판을 올리면 이 응답의 판도 함께 바뀐다(AGENTS 7).
 */
export const MY_OPENING_DAY_CALCULATION_VERSION = `my-opening-day-1+${AUCTION_LEDGER_CALCULATION_VERSION}`;

export interface MyOpeningDayRowRecord {
  readonly auctionAttemptId: bigint;
  readonly registeredBusinessId: bigint;
  /** 이 공고에 넣은 내 줄 가운데 대표인가다. 고르는 규칙은 결과 화면과 같다(`representativeOf`). */
  readonly representative: boolean;
  /** 명단에 적힌 금액이다. `own.value`의 금액과 같다(#1604). 단가 공고는 `own.value`가 없어도 이 금액은 있다. */
  readonly submittedAmount: Money | null;
  readonly awardedAmount: Money | null;
  readonly rank: number | null;
  readonly own: LedgerOwnBid;
  readonly result: MyAuctionLedgerResult;
  readonly replay: LedgerReplay;
}

export interface MyOpeningDayRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly day: KstDate;
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuild: ReplayValuesRecord["build"];
  readonly rows: readonly MyOpeningDayRowRecord[];
}

export class GetMyOpeningDay {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly summary: Pick<AuctionLedgerReader, "roundSummaryBasis">,
    private readonly ledger: Pick<MyAuctionLedgerReader, "findRosterFacts">,
    private readonly submissions: OwnSubmissionReader,
    private readonly replay: AccountReplayValues,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly day: string }): Effect.Effect<
    MyOpeningDayRecord,
    OpeningDayNotOnCalendar | ProcurementDependencyUnavailable
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof OpeningDayNotOnCalendar ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: { readonly workspaceId: bigint; readonly day: string }): Promise<MyOpeningDayRecord> {
    const asOf = this.clock.now();
    const window = openingDayWindow(input.day);
    const read = await this.readSnapshot(input.workspaceId, window);
    // 공개 판정이 값 읽기보다 먼저다. 공개 전 공고는 다시 계산한 값도 묻지 않는다.
    const published = read.facts.filter((fact) => rosterPublished(fact.openedAt, asOf));
    const replay = await this.replay.read({ workspaceId: input.workspaceId, facts: published });
    const submissions = new Map(read.submissions.map((entry) => [replayKey(entry.supplierPartyId, entry.auctionAttemptId), entry]));
    const rows = published.flatMap((fact) => {
      const key = replayKey(fact.supplierPartyId, fact.auctionAttemptId);
      const row = rowOf(fact, submissions.get(key), replay.values.get(key) ?? REPLAY_NOT_COMPUTED);
      if (row === null) return [];
      // 업체 하나에 사업장이 둘 이어져 있으면 줄도 둘이다. 장부의 줄 규칙과 같다.
      return read.businesses
        .filter((business) => business.supplierPartyId === fact.supplierPartyId)
        .map((business) => ({ ...row, registeredBusinessId: business.registeredBusinessId }));
    });
    const representatives = representativeRowsOf(rows);
    return {
      asOf,
      calculationVersion: splitCalculationVersion(MY_OPENING_DAY_CALCULATION_VERSION, replay.splitRule),
      day: window.day,
      roundSummaryBuildId: read.roundSummaryBuildId,
      replayBuild: replay.build,
      rows: rows.map((row) => ({ ...row, representative: representatives.has(row) })),
    };
  }

  private async readSnapshot(workspaceId: bigint, window: OpeningDayWindow) {
    return this.snapshot.run(async (handle) => {
      // 계정의 활성 등록 전부다. 남의 업체는 묻지 않으므로 이 응답으로 다른 업체의 값을 볼 길이 없다.
      const businesses = await selectMyLedgerBusinesses(this.businesses, handle, workspaceId, null);
      const roundSummaryBuildId = (await this.summary.roundSummaryBasis(handle))?.buildId ?? null;
      const supplierPartyIds = partiesOf(businesses);
      if (roundSummaryBuildId === null || supplierPartyIds.length === 0) return { businesses, roundSummaryBuildId, facts: [], submissions: [] };
      const { openedFrom, openedBefore } = window;
      return {
        businesses,
        roundSummaryBuildId,
        facts: await this.ledger.findRosterFacts(handle, { openedFrom, openedBefore, supplierPartyIds }),
        submissions: await this.submissions.find(handle, { openedFrom, openedBefore, supplierPartyIds }),
      };
    });
  }
}

type OwnRow = Omit<MyOpeningDayRowRecord, "representative">;

function rowOf(
  fact: AuctionLedgerFactRecord,
  submission: OwnSubmissionRecord | undefined,
  replay: LedgerReplay,
): Omit<OwnRow, "registeredBusinessId"> | null {
  const facts = ledgerRowFacts(fact);
  // 명단에 이 업체 줄이 없으면 넣은 공고가 아니다. reader가 이미 넣은 공고만 고르지만, 줄이 없는 사실로 `넣은 값 없음` 줄을 만들지 않는다.
  if (facts.own === null) return null;
  const submittedAmount = submission?.amount ?? null;
  // 장부는 셋째 자리 투찰률끼리 견준다. 하한에 40원 못 미친 값이 90.000으로 반올림되면 장부에서는 하한 위인데 하루 그림의 점은 하한 아래에 있다. 금액을
  // 모르는 줄은 그림에도 점이 없으므로 장부의 답을 그대로 쓴다.
  const own = { ...facts.own, belowFloor: belowFloorAmount(submittedAmount, fact) ?? facts.own.belowFloor };
  return {
    auctionAttemptId: fact.auctionAttemptId,
    submittedAmount,
    awardedAmount: submission?.awardedAmount ?? null,
    rank: submission?.rank ?? null,
    own,
    result: myAuctionLedgerResultOf({ outcome: facts.outcome, own }, fact.rosterObserved),
    replay,
  };
}

/** 공고마다 대표 줄 하나를 고른다. 값을 옮길 수 없는 줄은 서로 견줄 수 없으므로 후보가 아니고, 그런 줄뿐인 공고에는 대표가 없다. */
function representativeRowsOf(rows: readonly OwnRow[]): ReadonlySet<OwnRow> {
  const byAuction = new Map<bigint, OwnRow[]>();
  for (const row of rows) byAuction.set(row.auctionAttemptId, [...byAuction.get(row.auctionAttemptId) ?? [], row]);
  return new Set([...byAuction.values()].flatMap((entries) => {
    const chosen = representativeOf(entries.flatMap((row) =>
      row.own.value === null ? [] : [{ row, value: row.own.value, won: row.own.won, belowFloor: row.own.belowFloor }]));
    return chosen === null ? [] : [chosen.row];
  }));
}
