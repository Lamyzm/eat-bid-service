/**
 * @module 책임: 홈 집계 — 요청 계정의 고른 사업장들의 놓쳤지만 eatbid면 낙찰(결과 기간 집계와 같은 공고 단위 셈), 홈 줄(개찰 날·이번 달·새로 나온
 * 결과), 확장 연결 — 을 한 요청으로 모으는 use case를 소유한다(ADR 0129 결정 1, PDR-0038 결정 1·9).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import { roundSummaryBasisKey, type RoundSummaryBasis } from "../../../platform/database/round-summary/round-summary-basis";
import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { ReadinessReader } from "../../account/application/readiness-reader";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { ResultSeenCursorReader } from "../../account/application/result-seen-cursor-repository";
import { kstDateOf, type KstDate } from "../domain/kst-day";
import { kstMonthOf, kstMonthsBetween, kstMonthStart, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { type AccountReplayValues, splitCalculationVersion } from "../shared/value-split/application/account-replay-values";
import type { AuctionLedgerReader } from "./auction-ledger-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { RESULT_PERIODS_CALCULATION_VERSION } from "./get-my-result-periods";
import { partiesOf, selectMyLedgerBusinesses } from "./my-auction-ledger";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import type { MyHomeReader } from "./my-home-reader";
import { closingAskedOf, closingTodayOf, type MyHomeClosingRowRecord } from "../home/application/home-closing-today";
import type { MyHomeRegionRecord } from "../home/application/home-region";
import { openedCandidatesOf, upcomingRowsOf, withReplay, type MyHomeRowRecord } from "./my-home-rows";
import {
  firstVisitBaseline,
  monthOf,
  openingDayOf,
  situationOf,
  type MyHomeMonthRecord,
  type MyHomeOpeningDayRecord,
  type MyHomeSituationRecord,
} from "./my-home-sections";
import type { MyResultTallyReader, MyResultTallyRecord } from "./my-result-tallies";
import { replayComparisonOf, type ResultReplayComparison } from "./replay-comparison";
import type { ResultSpan } from "./result-period-tally";

/** 놓쳤지만 eatbid면 낙찰의 달 수다 — 이번 달까지 12달(PDR-0038 결정 1, 홈 칸의 달별 막대). 공개 계약 `myHomeReplayMonths`와 같다. */
export const MY_HOME_REPLAY_MONTHS = 12;
/** 다음 개찰을 찾는 창이다. eaT 공고는 게시부터 마감까지 길어야 두세 주라 확장이 관측한 넣은 공고는 이 안에서 개찰한다. */
const NEXT_OPENING_LOOKAHEAD = Temporal.Duration.from({ hours: 24 * 31 });
/**
 * 숫자와 줄은 두 읽기 스냅샷에서 온다(숫자는 결과 화면과 같은 기간 셈 읽기가 자기 스냅샷을 연다). 그 사이 회차 요약이나 재생 성적이 바뀌면
 * 한 응답 안에서 숫자와 줄이 다른 시점을 말하므로 한 번 더 읽는다. 두 번째도 어긋나면 그대로 내고 근거에는 숫자의 기준을 싣는다 — 수집은
 * 몇 분에 한 번 발행돼 두 번 연달아 걸릴 일은 드물고, 끝없이 다시 읽으면 요청이 끝나지 않을 수 있다.
 */
const READ_ATTEMPTS = 2;

/**
 * 홈 셈의 판이다. 숫자는 결과 기간 집계 판(`RESULT_PERIODS_CALCULATION_VERSION`, 장부 규칙 포함)을 따르므로 함께 적는다. 칸의 규칙(놓쳤지만
 * 기간, 개찰 날, 새 결과 기준 시각)을 바꾸면 앞 판을 올린다(AGENTS 7). 2는 펼침판(공고 단위 셈, 개찰 날, 12달)이다.
 */
export const MY_HOME_CALCULATION_VERSION = `home-2+${RESULT_PERIODS_CALCULATION_VERSION}`;

export interface MyHomeRecord {
  readonly asOf: Temporal.Instant;
  readonly today: KstDate;
  readonly month: KstMonth;
  readonly calculationVersion: string;
  readonly businesses: readonly {
    readonly registeredBusinessId: bigint;
    readonly linked: boolean;
    readonly extensionConnectedAt: Temporal.Instant | null;
  }[];
  readonly situation: MyHomeSituationRecord;
  readonly openingDay: MyHomeOpeningDayRecord | null;
  readonly thisMonth: MyHomeMonthRecord | null;
  /** 견준 공고가 없으면 `comparison`이 null이다(0건과 다르다). */
  readonly replayWins: {
    readonly span: ResultSpan;
    readonly comparison: ResultReplayComparison | null;
    readonly months: readonly { readonly month: KstMonth; readonly comparison: ResultReplayComparison | null }[];
  };
  /** `includeRegion`을 준 요청에만 있다. 넣은 공고의 시도를 하나도 읽지 못했으면 null이다. */
  readonly region?: MyHomeRegionRecord | null;
  /** `includeClosingToday`를 준 요청에만 있다. 오늘 마감하는 공고에 내가 넣은 줄이다. */
  readonly closingToday?: readonly MyHomeClosingRowRecord[];
  /** 숫자가 읽은 회차 요약의 기준이다. 활성 build가 없으면 null이다. */
  readonly roundSummary: RoundSummaryBasis | null;
  readonly replayBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
}

export type MyHomeFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden;

export interface GetMyHomeInput {
  readonly workspaceId: bigint;
  /** 세션이 해소한 사람이다. '확인함' 커서는 workspace·사람 쌍마다 하나다(ADR 0129 결정 2). */
  readonly principalId: bigint;
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  /** 참이면 최근 1년에 넣은 공고가 가장 많은 공고지역 시도를 함께 낸다(계약 `include=region`). */
  readonly includeRegion?: boolean;
  /** 참이면 오늘 마감하는 공고에 내가 넣은 줄과 그 마감 시각을 함께 낸다(계약 `include=closing-today`). */
  readonly includeClosingToday?: boolean;
}

/**
 * 홈의 기간이다. 놓쳤지만 eatbid면 낙찰은 이번 달까지 12달이다. 홈 줄은 지난달 첫날부터 읽는다 — 새 결과는 최근에 실린 결과라 지난달이면 달
 * 경계에 걸린 결과까지 넉넉하고, 줄 칸(개찰 날·이번 달)은 이번 달 뒤만 본다.
 */
export function homeSpans(month: KstMonth): { readonly replay: ResultSpan; readonly rowsFrom: KstMonth } {
  return {
    replay: { fromMonth: shiftKstMonth(month, -(MY_HOME_REPLAY_MONTHS - 1)), throughMonth: month },
    rowsFrom: shiftKstMonth(month, -1),
  };
}

export class GetMyHome {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly tallies: MyResultTallyReader,
    private readonly businesses: RegisteredBusinessReader,
    private readonly ledger: AuctionLedgerReader,
    private readonly rows: MyHomeReader,
    private readonly ledgerRows: MyAuctionLedgerReader,
    /** 다시 계산한 값의 재료다. 비운 채 부르면 503이다 — 값이 있는 공고를 없다고 말하지 않는다. */
    private readonly replay: AccountReplayValues,
    private readonly cursors: ResultSeenCursorReader,
    /** 확장 연결(사업장별 첫 eaT 관측)을 읽는다. `내 계정` 준비 상태와 같은 사실이다(PDR-0017 결정 3). */
    private readonly readiness: ReadinessReader,
    private readonly clock: Clock,
  ) {}

  execute(input: GetMyHomeInput): Effect.Effect<MyHomeRecord, MyHomeFailure> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetMyHomeInput): Promise<MyHomeRecord> {
    for (let attempt = 1; ; attempt += 1) {
      const read = await this.readOnce(input);
      if (read.consistent || attempt >= READ_ATTEMPTS) return read.record;
    }
  }

  private async readOnce(input: GetMyHomeInput): Promise<{ readonly record: MyHomeRecord; readonly consistent: boolean }> {
    // 요청당 한 번 읽는다. 기간·창·오늘·새 결과 기준 시각이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const month = kstMonthOf(asOf);
    const today = kstDateOf(asOf);
    const spans = homeSpans(month);
    // 숫자는 결과 화면과 같은 기간 셈 읽기다 — 같은 기간이면 같은 숫자다(ADR 0129 결정 1). 소유 판정(남의 사업장 403)도 여기서 먼저 한다.
    const tally = await this.tallies.read(this.snapshot, { workspaceId: input.workspaceId, businessIds: input.businessIds, span: spans.replay, asOf });
    const selectedIds = tally.selected.map((business) => business.registeredBusinessId);
    // 줄·커서·확장 연결은 서로 기다릴 까닭이 없다. 셋이 다른 연결을 쓰므로 요청 하나가 풀을 셋까지 쓴다.
    const [lines, cursor, readiness] = await Promise.all([
      this.readRows(input, tally, spans, asOf),
      this.cursors.readCursor({ workspaceId: input.workspaceId, principalId: input.principalId }),
      this.readiness.read(input.workspaceId),
    ]);
    const connectedAt = new Map(readiness.businesses.map((business) => [business.registeredBusinessId, business.firstEatObservedAt]));
    // 칸은 고른 사업장의 줄만 쓴다. 새 결과만 계정 사업장 전부의 줄로 센다(`situationOf` 호출 참고).
    const selectedSet = new Set(selectedIds);
    const rows = lines.rows.filter((row) => selectedSet.has(row.registeredBusinessId));
    const record: MyHomeRecord = {
      asOf,
      today,
      month,
      calculationVersion: splitCalculationVersion(MY_HOME_CALCULATION_VERSION, tally.splitRule ?? lines.splitRule),
      businesses: tally.selected.map((business) => ({
        registeredBusinessId: business.registeredBusinessId,
        linked: business.supplierPartyId !== null,
        extensionConnectedAt: connectedAt.get(business.registeredBusinessId) ?? null,
      })),
      // '확인함' 커서는 workspace·사람마다 하나다(ADR 0129 결정 2). 고른 사업장의 결과만 세면 화면이 그 발행 시각까지 커서를 옮길 때 고르지 않은
      // 사업장의 같은 build 결과가 한 번도 보이지 않은 채 확인 처리된다. 그래서 새 결과는 사업장 고르기와 상관없이 계정 사업장 전부로 센다.
      situation: situationOf({
        rows: lines.rows,
        seenThrough: cursor?.seenThrough ?? firstVisitBaseline(asOf),
        hasToday: lines.rows.some((row) => kstDateOf(row.openedAt) === today),
      }),
      openingDay: openingDayOf(rows, asOf),
      thisMonth: monthOf(rows, month),
      replayWins: {
        span: spans.replay,
        comparison: replayComparisonOf(tally.tallies.auctions(spans.replay), "selected"),
        months: kstMonthsBetween(spans.replay.fromMonth, spans.replay.throughMonth)
          .map((each) => ({ month: each, comparison: replayComparisonOf(tally.tallies.auctions({ fromMonth: each, throughMonth: each }), "selected") })),
      },
      ...(input.includeRegion ? { region: lines.region } : {}),
      ...(input.includeClosingToday ? { closingToday: closingTodayOf(rows, lines.closings, today) } : {}),
      roundSummary: tally.roundSummary,
      // 숫자가 지표라 숫자의 기준을 싣는다. 숫자 쪽이 재생 값을 물을 공고가 없어 build를 읽지 않았으면 줄 쪽 build다.
      replayBuild: tally.replayBuild ?? lines.replayBuild,
    };
    // 한쪽이 재생 성적을 읽지 않았으면(물을 공고가 없음) 견줄 것이 없다.
    const sameReplay = tally.replayBuild === null || lines.replayBuild === null || tally.replayBuild.buildId === lines.replayBuild.buildId;
    return { record, consistent: roundSummaryBasisKey(lines.roundSummary) === roundSummaryBasisKey(tally.roundSummary) && sameReplay };
  }

  /**
   * 홈 줄은 지난달 첫날부터 지금까지 개찰한 줄과 앞으로 31일 안에 개찰할 줄이다. 한 읽기 스냅샷에서 명단 줄과 확장 관측 줄을 읽는다 — 다른
   * 시점을 보면 같은 (공고, 사업장)이 두 번 서거나 빠진다. 활성 회차 요약 build가 없으면 장부처럼 줄이 없다.
   *
   * 줄은 계정의 활성 사업장 전부로 읽는다 — 새 결과가 사업장 고르기와 상관없이 계정 단위다. 고르지 않은 요청이면 기간 셈 읽기가 이미
   * 전부를 골랐으므로 등록 목록을 다시 읽지 않는다.
   */
  private async readRows(
    input: GetMyHomeInput,
    { selected, ticketGroups }: Pick<MyResultTallyRecord, "selected" | "ticketGroups">,
    spans: ReturnType<typeof homeSpans>,
    asOf: Temporal.Instant,
  ): Promise<{
    readonly rows: readonly MyHomeRowRecord[];
    readonly region: MyHomeRegionRecord | null;
    readonly closings: ReadonlyMap<bigint, Temporal.Instant>;
    readonly roundSummary: RoundSummaryBasis | null;
    readonly replayBuild: MyHomeRecord["replayBuild"];
    readonly splitRule: string | null;
  }> {
    const openedFrom = kstMonthStart(spans.rowsFrom);
    const read = await this.snapshot.run(async (handle) => {
      const roundSummary = await this.ledger.roundSummaryBasis(handle);
      const all = input.businessIds === null ? selected : await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, null);
      if (roundSummary === null || all.length === 0) return { roundSummary, all, region: null, closings: new Map(), roster: [], observed: [] };
      const supplierPartyIds = partiesOf(all);
      const roster = supplierPartyIds.length === 0 ? [] : await this.rows.findRosterFacts(handle, { openedFrom, openedBefore: asOf, supplierPartyIds });
      // 홈의 다른 최근 1년 칸(놓쳤지만 eatbid면 낙찰)과 같은 기간·같은 고른 사업장이다.
      const region = input.includeRegion
        ? await this.regionOf(handle, { openedFrom: kstMonthStart(spans.replay.fromMonth), openedBefore: asOf, supplierPartyIds: partiesOf(selected) })
        : null;
      // 확장 관측은 지난 줄과 앞으로 개찰할 줄을 한 번에 읽고 지금으로 나눈다. 관측은 확장이 나온 뒤의 공고에만 있어 줄이 적다. 개찰 전 줄이
      // 싣는 eaT 목록 참여 수는 같은 읽기에서 열린 공고 스냅숏의 마지막 관측으로 붙인다.
      const observed = await this.ledgerRows.findObservedRounds(handle, {
        openedFrom,
        openedBefore: asOf.add(NEXT_OPENING_LOOKAHEAD),
        registeredBusinessIds: all.map((business) => business.registeredBusinessId),
        withListedBidCount: true,
      });
      const closings = input.includeClosingToday
        ? await this.rows.findClosings(handle, closingAskedOf([...roster, ...observed.map(({ round }) => round)], kstDateOf(asOf)))
        : new Map();
      return { roundSummary, all, region, closings, roster, observed };
    });
    const opened = read.observed.filter((record) => Temporal.Instant.compare(record.round.openedAt, asOf) < 0);
    const upcoming = read.observed.filter((record) => Temporal.Instant.compare(record.round.openedAt, asOf) >= 0);
    const candidates = openedCandidatesOf({ selected: read.all, roster: read.roster, observed: opened });
    const replay = await this.replay.read({
      workspaceId: input.workspaceId,
      facts: candidates.flatMap((candidate) => candidate.partyFact === null ? [] : [candidate.partyFact]),
      ticketGroups,
    });
    return {
      rows: [...withReplay(candidates, replay.values), ...upcomingRowsOf(upcoming)],
      region: read.region,
      closings: read.closings,
      roundSummary: read.roundSummary,
      replayBuild: replay.build,
      splitRule: replay.splitRule,
    };
  }

  /** 넣은 공고가 가장 많은 시도에 화면이 쓸 코드 참조(이름)를 붙인다. 줄과 같은 스냅샷에서 읽는다. */
  private async regionOf(handle: TransactionHandle, input: Parameters<MyHomeReader["findTopSido"]>[1]): Promise<MyHomeRegionRecord | null> {
    const tally = await this.rows.findTopSido(handle, input);
    if (tally === null) return null;
    const sido = (await this.ledger.findCodeReferences(handle, [tally.sidoId])).get(tally.sidoId);
    return sido === undefined ? null : { sido, auctionCount: tally.auctionCount, countedAuctions: tally.countedAuctions };
  }
}
