/**
 * @module 책임: 홈 집계 — 요청 계정의 고른 사업장들의 증거 기간 숫자·월별 결과(결과 기간 집계와 같은 셈), 홈 줄(이번 달·오늘·다음 개찰·eatbid 값이었다면
 * 낙찰된 공고·새로 나온 결과), 마감 임박 넣을 공고, 상황, 내 참가제한지역 — 을 한 요청으로 모으는 use case를 소유한다(ADR 0129 결정 1, #1178).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { ResultSeenCursorReader } from "../../account/application/result-seen-cursor-repository";
import { kstDateOf, type KstDate } from "../domain/kst-day";
import { kstMonthOf, kstMonthsBetween, kstMonthStart, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { readReplayValues, type ReplayValueReader } from "./auction-ledger-replay";
import type { AuctionLedgerReader } from "./auction-ledger-reader";
import { BidBoardBusinessNotOwned } from "./bid-board-scope";
import type { BusinessAreaReader } from "./business-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { businessAreaWindowOf } from "./get-my-bid-board";
import { RESULT_PERIODS_CALCULATION_VERSION } from "./get-my-result-periods";
import { partiesOf, selectMyLedgerBusinesses, type MyLedgerBusiness } from "./my-auction-ledger";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import { readClosingSoon, type MyHomeClosingSoonRecord } from "./my-home-closing";
import type { MyHomeReader } from "./my-home-reader";
import { openedCandidatesOf, upcomingRowsOf, withReplay, type MyHomeRowRecord } from "./my-home-rows";
import {
  firstVisitBaseline,
  monthOf,
  nextOpeningOf,
  replayWinsOf,
  situationOf,
  todayOf,
  type MyHomeMonthRecord,
  type MyHomeNextOpeningRecord,
  type MyHomeReplayWinsRecord,
  type MyHomeSituationRecord,
  type MyHomeTodayRecord,
} from "./my-home-sections";
import type { MyResultTallyReader } from "./my-result-tallies";
import type { OpenAuctionReader } from "./open-auction-reader";
import type { ResultFigures, ResultSpan } from "./result-period-tally";

/** 증거 기간의 달 수다 — 이번 달 앞의 끝난 넉 달(PDR-0035 결정 3). */
export const MY_HOME_EVIDENCE_MONTHS = 4;
/** 다음 개찰을 찾는 창이다. eaT 공고는 게시부터 마감까지 길어야 두세 주라 확장이 관측한 넣은 공고는 이 안에서 개찰한다. */
const NEXT_OPENING_LOOKAHEAD = Temporal.Duration.from({ hours: 24 * 31 });
/**
 * 숫자와 줄은 두 읽기 스냅샷에서 온다(숫자는 결과 화면과 같은 기간 셈 읽기가 자기 스냅샷을 연다). 그 사이 회차 요약·재생 성적 build가 바뀌면
 * 한 응답 안에서 머리 숫자와 줄이 다른 build를 말하므로 한 번 더 읽는다. 두 번째도 어긋나면 그대로 내고 근거에는 숫자의 build를 싣는다 —
 * build는 30분마다 바뀌어 두 번 연달아 걸릴 일은 드물고, 끝없이 다시 읽으면 요청이 끝나지 않을 수 있다.
 */
const READ_ATTEMPTS = 2;

/**
 * 홈 셈의 판이다. 숫자는 결과 기간 집계 판(`RESULT_PERIODS_CALCULATION_VERSION`, 장부 규칙 포함)을 따르므로 함께 적는다. 칸의 규칙(증거 기간,
 * 상황 우선순위, 첫 방문 기준 시각, 마감 임박 창)을 바꾸면 앞 판을 올린다(AGENTS 7).
 */
export const MY_HOME_CALCULATION_VERSION = `home-1+${RESULT_PERIODS_CALCULATION_VERSION}`;

export interface MyHomeRecord {
  readonly asOf: Temporal.Instant;
  readonly today: KstDate;
  readonly month: KstMonth;
  readonly calculationVersion: string;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly linked: boolean }[];
  readonly situation: MyHomeSituationRecord;
  readonly nextOpening: MyHomeNextOpeningRecord | null;
  readonly todayOpenings: MyHomeTodayRecord | null;
  /** 회차 요약 build가 없으면 null이다(0건과 다르다). */
  readonly evidence: {
    readonly span: ResultSpan;
    readonly figures: ResultFigures;
    readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly figures: ResultFigures }[];
  } | null;
  readonly thisMonth: MyHomeMonthRecord | null;
  readonly closingSoon: MyHomeClosingSoonRecord;
  readonly replayWins: { readonly span: ResultSpan; readonly wins: MyHomeReplayWinsRecord | null };
  readonly monthly: readonly { readonly month: KstMonth; readonly figures: ResultFigures }[] | null;
  readonly eligibilityAreaIds: readonly bigint[];
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
}

export type MyHomeFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden;

export interface GetMyHomeInput {
  readonly workspaceId: bigint;
  /** 세션이 해소한 사람이다. '확인함' 커서는 workspace·사람 쌍마다 하나다(ADR 0129 결정 2). */
  readonly principalId: bigint;
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
}

/** 증거 기간(이번 달 앞의 끝난 넉 달)과 월별 결과 기간(그 넉 달과 이번 달)이다. 같은 기간 셈 읽기 하나로 둘을 낸다. */
export function homeSpans(month: KstMonth): { readonly evidence: ResultSpan; readonly monthly: ResultSpan } {
  const fromMonth = shiftKstMonth(month, -MY_HOME_EVIDENCE_MONTHS);
  return { evidence: { fromMonth, throughMonth: shiftKstMonth(month, -1) }, monthly: { fromMonth, throughMonth: month } };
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
    private readonly replay: ReplayValueReader | null,
    private readonly businessAreas: BusinessAreaReader,
    private readonly openAuctions: OpenAuctionReader,
    private readonly cursors: ResultSeenCursorReader,
    private readonly clock: Clock,
  ) {}

  execute(input: GetMyHomeInput): Effect.Effect<MyHomeRecord, MyHomeFailure> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => {
        if (cause instanceof RegisteredBusinessForbidden) return cause;
        // 기간 집계가 소유 판정을 먼저 하므로 오지 않지만, 마감 임박의 사업장 판정이 따로 거절해도 같은 403이다.
        if (cause instanceof BidBoardBusinessNotOwned) return new RegisteredBusinessForbidden();
        return new ProcurementDependencyUnavailable(cause);
      },
    });
  }

  private async read(input: GetMyHomeInput): Promise<MyHomeRecord> {
    for (let attempt = 1; ; attempt += 1) {
      const read = await this.readOnce(input);
      if (read.consistent || attempt >= READ_ATTEMPTS) return read.record;
    }
  }

  private async readOnce(input: GetMyHomeInput): Promise<{ readonly record: MyHomeRecord; readonly consistent: boolean }> {
    // 요청당 한 번 읽는다. 기간·창·오늘·상황 기준 시각이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const month = kstMonthOf(asOf);
    const today = kstDateOf(asOf);
    const spans = homeSpans(month);
    // 숫자는 결과 화면과 같은 기간 셈 읽기다 — 같은 기간이면 같은 숫자다(ADR 0129 결정 1). 소유 판정(남의 사업장 403)도 여기서 먼저 한다.
    const tally = await this.tallies.read(this.snapshot, { workspaceId: input.workspaceId, businessIds: input.businessIds, span: spans.monthly, asOf });
    const selectedIds = tally.selected.map((business) => business.registeredBusinessId);
    // 줄·마감 임박·커서는 서로 기다릴 까닭이 없다. 셋이 다른 연결을 쓰므로 요청 하나가 풀을 셋까지 쓴다.
    const [lines, closing, cursor] = await Promise.all([
      this.readRows(input, tally.selected, spans.monthly.fromMonth, asOf),
      this.readClosing(input, asOf),
      this.cursors.readCursor({ workspaceId: input.workspaceId, principalId: input.principalId }),
    ]);
    // 칸은 고른 사업장의 줄만 쓴다. 상황과 새 결과만 계정 사업장 전부의 줄로 센다(`situationOf` 호출 참고).
    const selectedSet = new Set(selectedIds);
    const rows = lines.rows.filter((row) => selectedSet.has(row.registeredBusinessId));
    const todays = todayOf(rows, today, selectedIds);
    const counted = tally.roundSummaryBuildId !== null;
    const record: MyHomeRecord = {
      asOf,
      today,
      month,
      calculationVersion: MY_HOME_CALCULATION_VERSION,
      businesses: tally.selected.map((business) => ({ registeredBusinessId: business.registeredBusinessId, linked: business.supplierPartyId !== null })),
      // '확인함' 커서는 workspace·사람마다 하나다(ADR 0129 결정 2). 고른 사업장의 결과만 세면 화면이 그 발행 시각까지 커서를 옮길 때 고르지 않은
      // 사업장의 같은 build 결과가 한 번도 보이지 않은 채 확인 처리된다. 그래서 상황과 새 결과는 사업장 고르기와 상관없이 계정 사업장 전부로 센다.
      // ①③을 가르는 오늘 내 개찰도 같은 줄로 본다 — 상황은 계정의 하루다.
      situation: situationOf({
        rows: lines.rows,
        seenThrough: cursor?.seenThrough ?? firstVisitBaseline(asOf),
        hasToday: todayOf(lines.rows, today, []) !== null,
      }),
      nextOpening: nextOpeningOf(rows, asOf),
      todayOpenings: todays,
      evidence: counted
        ? {
          span: spans.evidence,
          figures: tally.tallies.figures(spans.evidence),
          businesses: selectedIds.map((registeredBusinessId) => ({ registeredBusinessId, figures: tally.tallies.figures(spans.evidence, [registeredBusinessId]) })),
        }
        : null,
      thisMonth: monthOf(rows, month),
      closingSoon: closing.closing,
      // 재생 값이 있는 공고가 기간 안에 하나도 없으면 `no-replay`다. 증거 숫자의 `replay.kind`와 같은 판정이라 두 칸이 어긋나지 않는다.
      replayWins: {
        span: spans.evidence,
        wins: tally.tallies.figures(spans.evidence).replay.kind === "none" ? null : replayWinsOf(rows, spans.evidence),
      },
      monthly: counted
        ? kstMonthsBetween(spans.monthly.fromMonth, spans.monthly.throughMonth)
          .map((each) => ({ month: each, figures: tally.tallies.figures({ fromMonth: each, throughMonth: each }) }))
        : null,
      eligibilityAreaIds: closing.eligibilityAreaIds,
      roundSummaryBuildId: tally.roundSummaryBuildId,
      // 머리 숫자가 지표라 숫자의 build를 싣는다. 숫자 쪽이 재생 값을 물을 공고가 없어 build를 읽지 않았으면 줄 쪽 build다.
      replayBuild: tally.replayBuild ?? lines.replayBuild,
    };
    // 한쪽이 재생 성적을 읽지 않았으면(물을 공고가 없음) 견줄 것이 없다.
    const sameReplay = tally.replayBuild === null || lines.replayBuild === null || tally.replayBuild.buildId === lines.replayBuild.buildId;
    return { record, consistent: lines.roundSummaryBuildId === tally.roundSummaryBuildId && sameReplay };
  }

  /**
   * 홈 줄은 증거 기간 첫 달부터 지금까지 개찰한 줄과 앞으로 31일 안에 개찰할 줄이다. 한 읽기 스냅샷에서 명단 줄과 확장 관측 줄을 읽는다 — 다른
   * 시점을 보면 같은 (공고, 사업장)이 두 번 서거나 빠진다. 회차 요약 build가 없으면 장부처럼 줄이 없다.
   *
   * 줄은 계정의 활성 사업장 전부로 읽는다 — 상황과 새 결과가 사업장 고르기와 상관없이 계정 단위다. 고르지 않은 요청이면 기간 셈 읽기가 이미
   * 전부를 골랐으므로 등록 목록을 다시 읽지 않는다.
   */
  private async readRows(
    input: GetMyHomeInput,
    selected: readonly MyLedgerBusiness[],
    fromMonth: KstMonth,
    asOf: Temporal.Instant,
  ): Promise<{
    readonly rows: readonly MyHomeRowRecord[];
    readonly roundSummaryBuildId: bigint | null;
    readonly replayBuild: MyHomeRecord["replayBuild"];
  }> {
    const openedFrom = kstMonthStart(fromMonth);
    const read = await this.snapshot.run(async (handle) => {
      const roundSummaryBuildId = await this.ledger.activeRoundSummaryBuildId(handle);
      const all = input.businessIds === null ? selected : await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, null);
      if (roundSummaryBuildId === null || all.length === 0) return { roundSummaryBuildId, all, roster: [], observed: [] };
      const supplierPartyIds = partiesOf(all);
      const roster = supplierPartyIds.length === 0 ? [] : await this.rows.findRosterFacts(handle, { openedFrom, openedBefore: asOf, supplierPartyIds });
      // 확장 관측은 지난 줄과 앞으로 개찰할 줄을 한 번에 읽고 지금으로 나눈다. 관측은 확장이 나온 뒤의 공고에만 있어 줄이 적다.
      const observed = await this.ledgerRows.findObservedRounds(handle, {
        openedFrom,
        openedBefore: asOf.add(NEXT_OPENING_LOOKAHEAD),
        registeredBusinessIds: all.map((business) => business.registeredBusinessId),
      });
      return { roundSummaryBuildId, all, roster, observed };
    });
    const opened = read.observed.filter((record) => Temporal.Instant.compare(record.round.openedAt, asOf) < 0);
    const upcoming = read.observed.filter((record) => Temporal.Instant.compare(record.round.openedAt, asOf) >= 0);
    const candidates = openedCandidatesOf({ selected: read.all, roster: read.roster, observed: opened });
    const replay = await readReplayValues(this.replay, candidates.flatMap((candidate) => candidate.partyFact === null ? [] : [candidate.partyFact]));
    return {
      rows: [...withReplay(candidates, replay.values), ...upcomingRowsOf(upcoming)],
      roundSummaryBuildId: read.roundSummaryBuildId,
      replayBuild: replay.build,
    };
  }

  private async readClosing(input: GetMyHomeInput, asOf: Temporal.Instant): Promise<Awaited<ReturnType<typeof readClosingSoon>>> {
    const businessAreas = await this.businessAreas.read(input.workspaceId, businessAreaWindowOf(asOf));
    return await readClosingSoon({ reader: this.openAuctions, businessAreas, businessIds: input.businessIds, asOf });
  }
}
