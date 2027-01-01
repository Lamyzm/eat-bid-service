/**
 * @module 책임: 값 방식 집계 — 요청 계정의 고른 사업장들이 고른 달 구간에 넣은 공고를 방식(그 달 선정·K2·B0·V6)마다 견준 공고·실제 낙찰·그
 * 방식 값이었다면의 낙찰·금액과 달마다 숫자로 세고, 고른 방식의 놓친 공고 한 쪽을 장부 값으로 펴고, 사업장마다·해마다 숫자(opt-in, #1244)를 더하는
 * use case를 소유한다(PDR-0038 결정 9, #1241).
 *
 * 방식을 고르는 일은 하지 않는다(값 모델 장부 사장님 결정 4). 놓친 공고의 방식은 어느 줄의 목록을 펼칠지일 뿐이다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { LongComputation } from "../../../platform/event-loop/long-computation";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import { kstMonthsBetween, type KstMonth } from "../domain/kst-month";
import type { LedgerValue } from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";
import { RESULT_PERIODS_CALCULATION_VERSION, RESULT_PERIODS_FIRST_MONTH, trailingSpan, type ResultPeriodsRange } from "./get-my-result-periods";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import { readLedgerAuctions, type LedgerAuctionRecord } from "./my-ledger-auctions";
import { resultWindow, spanThrough, type MyResultTallyReader } from "./my-result-tallies";
import { yearSpansOf, type ResultSpan, type ResultTallyAuction } from "./result-period-tally";
import type { SelectableValueModel } from "../domain/value-model-selection";
import { comparisonOf, replayComparisonOf, selectedSourceOf, type AuctionComparison, type ReplayPick, type ResultReplayComparison } from "./replay-comparison";
import { splitCalculationVersion } from "../shared/value-split/application/account-replay-values";

/** 방식 줄의 순서다 — 그 달 선정이 첫 줄이라 홈 기본 칸(`replayWins`)과 같은 숫자가 표 맨 위에 선다. 공개 계약 `VALUE_METHODS`와 같다. */
export const VALUE_METHOD_PICKS: readonly ReplayPick[] = ["selected", "k2", "b0", "v6"];
/** 구간을 고르지 않았을 때의 달 수다 — 이번 달까지 12달(홈 `놓쳤지만 eatbid면 낙찰` 펼침). */
export const VALUE_METHOD_DEFAULT_MONTHS = 12;
/** 달마다 숫자가 싣는 달 수다. 공개 계약 `maxValueMethodMonths`와 같다. */
export const VALUE_METHOD_MONTHS = 24;
/** 놓친 공고 한 쪽의 줄 수다. 공개 계약 `valueMethodMissedPageSize`와 같다. */
export const VALUE_METHOD_MISSED_PAGE_SIZE = 50;
/**
 * 값 방식 집계의 판이다. 공고 고르기·결과 말·선정 값은 결과 기간 집계 판을 따르므로 함께 적는다. 방식 줄 규칙(B0로 물러서지 않음)이나 놓친
 * 공고 순서를 바꾸면 앞 판을 올린다(AGENTS 7).
 */
export const VALUE_METHOD_CALCULATION_VERSION = `methods-1+${RESULT_PERIODS_CALCULATION_VERSION}`;

/** 놓친 공고 하나다. 장부 값으로 편 공고에 그 방식 값(사업장마다 다르면 낙찰인 값 가운데 가장 낮은 값)을 더했다. */
export interface ValueMethodMissedRecord extends LedgerAuctionRecord {
  readonly methodValue: LedgerValue;
}

export interface MyValueMethodWinsRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly span: ResultSpan;
  /** 견준 공고가 없으면 `comparison`이 null이다(0건과 다르다). */
  readonly methods: readonly {
    readonly method: ReplayPick;
    readonly comparison: ResultReplayComparison | null;
    readonly months: readonly { readonly month: KstMonth; readonly comparison: ResultReplayComparison | null }[];
    /** `include=years`를 고르지 않았으면 없다. */
    readonly years?: readonly (ResultSpan & { readonly comparison: ResultReplayComparison | null })[];
  }[];
  /** `include=businesses`를 고르지 않았으면 null이다. 사업장 하나만 본 숫자라 사업장 × 공고 단위다. */
  readonly businesses: readonly {
    readonly registeredBusinessId: bigint;
    readonly linked: boolean;
    readonly methods: readonly { readonly method: ReplayPick; readonly compared: number; readonly replayWon: number }[];
  }[] | null;
  /** 그 달 선정 값이 어느 방식의 값과 같은가다. `include=selected-source`를 고르지 않았으면 null이다. */
  readonly selectedSource: {
    readonly method: SelectableValueModel | null;
    readonly months: readonly { readonly month: KstMonth; readonly method: SelectableValueModel | null }[];
  } | null;
  /** 방식을 고르지 않았으면 null이다. */
  readonly missed: {
    readonly method: ReplayPick;
    readonly total: number;
    readonly rows: readonly ValueMethodMissedRecord[];
    readonly nextCursor: bigint | null;
  } | null;
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
}

export interface GetMyValueMethodWinsInput {
  readonly workspaceId: bigint;
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  readonly range: ResultPeriodsRange;
  /** 놓친 공고를 펼칠 방식 줄이다. 방식을 고르는 값이 아니다. */
  readonly missedMethod: ReplayPick | null;
  /** 앞 쪽 마지막 공고 id다. */
  readonly cursor: bigint | null;
  /** 덧붙일 칸이다(#1244·#1416). 보내지 않으면 모두 거짓이다. */
  readonly include?: { readonly businesses: boolean; readonly years: boolean; readonly selectedSource?: boolean };
}

/** 쪽 키의 공고가 놓친 공고 목록에 없다. 빈 쪽으로 위장하면 "끝"과 "목록이 바뀜"을 가르지 못하므로 400이다. */
export class ValueMethodCursorUnknown extends Error {
  readonly _tag = "ValueMethodCursorUnknown";

  constructor() {
    super("value method missed cursor is not in the list");
  }
}

export type MyValueMethodWinsFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden | ValueMethodCursorUnknown;

export class GetMyValueMethodWins {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly tallies: MyResultTallyReader,
    private readonly ledgerRows: MyAuctionLedgerReader,
    private readonly clock: Clock,
  ) {}

  execute(input: GetMyValueMethodWinsInput): Effect.Effect<MyValueMethodWinsRecord, MyValueMethodWinsFailure> {
    return Effect.tryPromise({
      try: (signal) => this.read(input, new LongComputation(signal)),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden || cause instanceof ValueMethodCursorUnknown
        ? cause
        : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetMyValueMethodWinsInput, work: LongComputation): Promise<MyValueMethodWinsRecord> {
    // 요청당 한 번 읽는다. 창의 끝과 이번 달이 같은 시각을 쓴다(AGENTS 17).
    const { asOf, span: record } = spanThrough(RESULT_PERIODS_FIRST_MONTH, this.clock);
    const span = trailingSpan(record, input.range, VALUE_METHOD_DEFAULT_MONTHS);
    // 공고 고르기·선정 값은 결과 기간 집계와 같은 칸이다 — `selected` 줄이 홈 `replayWins`와 같은 숫자다. 소유 판정(403)도 여기서 먼저 한다.
    const tally = await this.tallies.read(this.snapshot, { work, workspaceId: input.workspaceId, businessIds: input.businessIds, span, asOf, withModels: true });
    const shownMonths = kstMonthsBetween(span.fromMonth, span.throughMonth).slice(-VALUE_METHOD_MONTHS);
    const compare = (period: ResultSpan, method: ReplayPick, businessIds?: readonly bigint[]) =>
      replayComparisonOf(work, tally.tallies.auctions(period, businessIds), method);
    const methods = await work.map(VALUE_METHOD_PICKS, async (method) => ({
      method,
      comparison: await compare(span, method),
      months: await work.map(shownMonths, async (month) => ({ month, comparison: await compare({ fromMonth: month, throughMonth: month }, method) })),
      ...(input.include?.years === true
        ? { years: await work.map(yearSpansOf(span), async (year) => ({ ...year, comparison: await compare(year, method) })) }
        : {}),
    }));
    // 사업장 하나만 고른 칸에서 세므로 `businessId`를 그 사업장으로 부른 숫자와 같다.
    const businesses = input.include?.businesses !== true ? null : await work.map(tally.selected, async (business) => ({
      registeredBusinessId: business.registeredBusinessId,
      linked: business.supplierPartyId !== null,
      methods: await work.map(VALUE_METHOD_PICKS, async (method) => {
        const comparison = await compare(span, method, [business.registeredBusinessId]);
        return { method, compared: comparison?.compared ?? 0, replayWon: comparison?.replayWon ?? 0 };
      }),
    }));
    const selectedSource = input.include?.selectedSource !== true ? null : {
      method: await selectedSourceOf(work, tally.tallies.auctions(span)),
      months: await work.map(shownMonths, async (month) =>
        ({ month, method: await selectedSourceOf(work, tally.tallies.auctions({ fromMonth: month, throughMonth: month })) })),
    };
    const head = { asOf, calculationVersion: splitCalculationVersion(VALUE_METHOD_CALCULATION_VERSION, tally.splitRule), span, methods, businesses, selectedSource, roundSummaryBuildId: tally.roundSummary?.buildId ?? null, replayBuild: tally.replayBuild };
    if (input.missedMethod === null) return { ...head, missed: null };
    // 놓친 공고는 고른 사업장 어느 곳도 낙찰하지 못했고 그 방식 값이었다면 낙찰인 공고다 — 숫자의 `replayWonMissed`와 같은 공고다.
    const missed = (await missedOf(work, tally.tallies.auctions(span), input.missedMethod))
      .sort((left, right) => right.day.localeCompare(left.day) || (left.auctionAttemptId < right.auctionAttemptId ? 1 : -1));
    const start = input.cursor === null ? 0 : missed.findIndex((row) => row.auctionAttemptId === input.cursor) + 1;
    if (start === 0 && input.cursor !== null) throw new ValueMethodCursorUnknown();
    const page = missed.slice(start, start + VALUE_METHOD_MISSED_PAGE_SIZE);
    const ledger = await this.snapshot.run((handle) => readLedgerAuctions(handle, this.ledgerRows, {
      window: resultWindow(span, asOf),
      auctionAttemptIds: page.map((row) => row.auctionAttemptId),
      selected: tally.selected,
    }));
    const byId = new Map(ledger.map((auction) => [auction.auctionAttemptId, auction]));
    const last = page.at(-1);
    return {
      ...head,
      missed: {
        method: input.missedMethod,
        total: missed.length,
        // 장부 읽기가 다른 스냅샷이라 그 사이 사라진 공고는 싣지 않는다 — 비운 값으로 채우지 않는다(AGENTS 3).
        rows: page.flatMap((row) => {
          const auction = byId.get(row.auctionAttemptId);
          return auction === undefined ? [] : [{ ...auction, methodValue: row.replayWin }];
        }),
        nextCursor: last !== undefined && start + page.length < missed.length ? last.auctionAttemptId : null,
      },
    };
  }
}

/** 고른 사업장 어느 곳도 낙찰하지 못했고 그 방식 값이었다면 낙찰인 공고다. */
async function missedOf(work: LongComputation, auctions: Iterable<ResultTallyAuction>, method: ReplayPick) {
  const missed: (AuctionComparison & { readonly replayWin: LedgerValue })[] = [];
  for (const auction of auctions) {
    if (work.due()) await work.turn();
    const comparison = comparisonOf(auction, method);
    if (comparison === null || comparison.winner !== undefined || comparison.replayWin === null) continue;
    missed.push({ ...comparison, replayWin: comparison.replayWin });
  }
  return missed;
}
