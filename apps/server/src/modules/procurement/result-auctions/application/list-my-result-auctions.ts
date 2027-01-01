/**
 * @module 책임: 결과 공고 목록 — 요청 계정의 고른 사업장들이 고른 달 구간에 넣은 공고를 결과 기간 셈 칸에서 골라 찾기·결과·비교 거름을 걸고,
 * 공고 한 줄씩 쪽으로 펴며, 공고 단위 건수(opt-in)와 날짜별 수를 내는 use case를 소유한다(PDR-0038 결정 9, #1244).
 *
 * 읽기를 필요한 만큼만 한다. 기관 이름·제목·품목은 찾기가 있을 때만 구간 전체에서 읽되 회차 요약의 이름 칸만 읽고(`ResultAuctionLabelReader`),
 * 줄의 값(하한·낙찰·내 값)은 쪽에 든 공고만 그 공고들의 개찰 시각 창으로 장부 사실을 읽는다. 재생 값은 비교 거름이나 건수를 물었을 때만 구간
 * 전체에서 묻고 아니면 쪽에 든 공고만 묻는다 — 닫힌 칸과 다음 쪽 읽기가 기간 전체를 방식 넷으로 다시 세지 않게 한다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { LongComputation } from "../../../../platform/event-loop/long-computation";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { KstDate } from "../../domain/kst-day";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { RESULT_PERIODS_CALCULATION_VERSION, RESULT_PERIODS_FIRST_MONTH, servedSpan, type ResultPeriodsRange } from "../../application/get-my-result-periods";
import type { MyLedgerBusiness } from "../../application/my-auction-ledger";
import type { MyAuctionLedgerReader } from "../../application/my-auction-ledger-reader";
import type { MyAuctionLedgerResult } from "../../application/my-auction-ledger-result";
import { readLedgerAuctions, type LedgerAuctionRecord } from "../../application/my-ledger-auctions";
import { spanThrough, type MyResultRowsRecord, type MyResultTallyReader } from "../../application/my-result-tallies";
import { auctionResultOf } from "../../application/auction-representative";
import type { ReplayPick } from "../../application/replay-comparison";
import type { ResultSpan, ResultTallyAuction } from "../../application/result-period-tally";
import {
  compareCountsOf,
  compareKindOf,
  countsOf,
  daysOf,
  matchesCompare,
  matchesSearch,
  type ResultAuctionCompare,
  type ResultAuctionCompareCounts,
  type ResultAuctionCounts,
} from "./result-auction-list";
import type { ResultAuctionLabelReader } from "./result-auction-label-reader";
import { resultAuctionRowOf, type ResultAuctionRowRecord } from "./result-auction-row";
import { openingOrder } from "../../shared/result-tally/application/opening-order";
import { splitCalculationVersion } from "../../shared/value-split/application/account-replay-values";

/** 한 쪽의 공고 수다. 공개 계약 `resultAuctionsPageSize`와 같다. */
export const RESULT_AUCTIONS_PAGE_SIZE = 120;
/**
 * 결과 공고 목록의 판이다. 공고 고르기·결과 말·선정 값은 결과 기간 집계 판을 따르므로 함께 적는다. 대표 값·비교 갈래·정렬 규칙을 바꾸면 앞 판을
 * 올린다(AGENTS 7).
 */
export const RESULT_AUCTIONS_CALCULATION_VERSION = `result-auctions-1+${RESULT_PERIODS_CALCULATION_VERSION}`;

export interface ListMyResultAuctionsInput {
  readonly workspaceId: bigint;
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  readonly range: ResultPeriodsRange;
  readonly result: MyAuctionLedgerResult | null;
  /** 비교 거름과 그 방식이다. 둘이 함께인지와 결과 거름과 겹치지 않는지는 계약이 검사했다. */
  readonly compare: { readonly filter: ResultAuctionCompare; readonly method: ReplayPick } | null;
  readonly search: string | null;
  readonly cursor: bigint | null;
  /** 다시 읽을 공고다. 쪽·거름·찾기·건수와 함께 오지 않는다(계약이 검사했다). */
  readonly ids: readonly bigint[] | null;
  readonly withCounts: boolean;
}

export interface MyResultAuctionsRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly span: ResultSpan;
  /** `include=counts`를 고르지 않았으면 null이다. */
  readonly counts: { readonly results: ResultAuctionCounts; readonly compare: readonly ResultAuctionCompareCounts[] } | null;
  readonly rows: readonly ResultAuctionRowRecord[];
  readonly days: readonly { readonly day: KstDate; readonly auctions: number; readonly won: number }[];
  readonly nextCursor: bigint | null;
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
}

/** 쪽 키의 공고가 목록에 없다. 빈 쪽으로 위장하면 "끝"과 "목록이 바뀜"을 가르지 못하므로 400이다. */
export class ResultAuctionCursorUnknown extends Error {
  readonly _tag = "ResultAuctionCursorUnknown";

  constructor() {
    super("result auction cursor is not in the list");
  }
}

export type ListMyResultAuctionsFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden | ResultAuctionCursorUnknown;

interface ListContext {
  readonly work: LongComputation;
  readonly span: ResultSpan;
  readonly asOf: Temporal.Instant;
  readonly selected: readonly MyLedgerBusiness[];
}

/**
 * 장부 사실을 읽을 창이다. 쪽에 든 공고의 첫 개찰 시각부터 마지막 개찰 시각 바로 뒤까지라, 구간이 9년이어도 장부 SQL이 그 창의 투찰만 훑는다.
 * 공고 id로도 거르므로 창 안의 다른 공고는 싣지 않는다.
 */
function pageWindow(page: readonly ResultTallyAuction[]): { readonly openedFrom: Temporal.Instant; readonly openedBefore: Temporal.Instant } | null {
  const times = page.flatMap(({ entries }) => entries[0]?.openedAt === undefined ? [] : [entries[0].openedAt]);
  if (times.length === 0) return null;
  const sorted = [...times].sort((left, right) => left.epochMilliseconds - right.epochMilliseconds);
  const first = sorted[0];
  const last = sorted.at(-1);
  return first === undefined || last === undefined ? null : { openedFrom: first, openedBefore: last.add({ seconds: 1 }) };
}

export class ListMyResultAuctions {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly tallies: MyResultTallyReader,
    private readonly ledgerRows: MyAuctionLedgerReader,
    /** 찾기가 읽는 이름 칸이다. 장부 사실보다 가볍게 기간 전체를 읽는다. */
    private readonly names: ResultAuctionLabelReader,
    private readonly clock: Clock,
  ) {}

  execute(input: ListMyResultAuctionsInput): Effect.Effect<MyResultAuctionsRecord, ListMyResultAuctionsFailure> {
    return Effect.tryPromise({
      try: (signal) => this.read(input, new LongComputation(signal)),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden || cause instanceof ResultAuctionCursorUnknown
        ? cause
        : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: ListMyResultAuctionsInput, work: LongComputation): Promise<MyResultAuctionsRecord> {
    // 요청당 한 번 읽는다. 창의 끝과 이번 달이 같은 시각을 쓴다(AGENTS 17).
    const { asOf, span: record } = spanThrough(RESULT_PERIODS_FIRST_MONTH, this.clock);
    const span = servedSpan(record, input.range);
    // 공고 고르기·결과 말은 결과 기간 집계와 같은 칸이다. 소유 판정(403)도 여기서 먼저 한다.
    const rows = await this.tallies.readRows(this.snapshot, {
      work, workspaceId: input.workspaceId, businessIds: input.businessIds, span, asOf, ...(input.ids === null ? {} : { auctionAttemptIds: input.ids }),
    });
    const context: ListContext = { work, span, asOf, selected: rows.selected };
    if (input.ids !== null) return this.reread(rows, context);

    // 비교 거름과 건수는 구간 전체의 재생 값이 있어야 센다. 둘 다 없으면 쪽을 정한 뒤 그 공고만 묻는다.
    const replayAll = input.compare !== null || input.withCounts;
    const whole = await this.tallies.readTallies(work, rows, replayAll ? { withModels: true, replayFor: "all" } : { replayFor: new Set() });
    // 개찰 늦은 순, 같은 시각이면 공고 id 큰 순이다.
    let auctions: readonly ResultTallyAuction[] = (await openingOrder(work, whole.tallies.auctions(span))).reverse();
    if (input.search !== null) {
      const search = input.search;
      const ids = auctions.map((auction) => auction.auctionAttemptId);
      const names = await this.snapshot.run((handle) => this.names.findLabels(handle, ids, work));
      auctions = await work.filter(auctions, (auction) => {
        const name = names.get(auction.auctionAttemptId);
        return name !== undefined && matchesSearch(name, search);
      });
    }
    const filtered = await work.filter(auctions, (auction) => matchesFilters(auction, input));
    const start = input.cursor === null ? 0 : filtered.findIndex((auction) => auction.auctionAttemptId === input.cursor) + 1;
    if (start === 0 && input.cursor !== null) throw new ResultAuctionCursorUnknown();
    const pageIds = filtered.slice(start, start + RESULT_AUCTIONS_PAGE_SIZE).map((auction) => auction.auctionAttemptId);
    const valued = replayAll ? whole : await this.tallies.readTallies(work, rows, { withModels: true, replayFor: new Set(pageIds) });
    const page = pickAuctions(valued.tallies.auctions(span), pageIds);
    const pageLabels = await this.labels(context, page);
    const last = pageIds.at(-1);
    return {
      asOf,
      calculationVersion: splitCalculationVersion(RESULT_AUCTIONS_CALCULATION_VERSION, valued.splitRule),
      span,
      counts: input.withCounts ? { results: await countsOf(work, auctions), compare: await compareCountsOf(work, auctions) } : null,
      rows: rowsOf(page, pageLabels),
      days: daysOf(filtered, page),
      nextCursor: last !== undefined && start + pageIds.length < filtered.length ? last : null,
      roundSummaryBuildId: rows.roundSummary?.buildId ?? null,
      replayBuild: valued.replayBuild,
    };
  }

  /** 고른 공고만 다시 읽는다. `rows`가 이미 그 공고의 줄뿐이다. 구간 안에서 내 사업장이 넣은 공고만 싣고 쪽은 없다. */
  private async reread(rows: MyResultRowsRecord, context: ListContext): Promise<MyResultAuctionsRecord> {
    const valued = await this.tallies.readTallies(context.work, rows, { withModels: true, replayFor: "all" });
    const page = (await openingOrder(context.work, valued.tallies.auctions(context.span))).reverse();
    const labels = await this.labels(context, page);
    return {
      asOf: context.asOf,
      calculationVersion: splitCalculationVersion(RESULT_AUCTIONS_CALCULATION_VERSION, valued.splitRule),
      span: context.span,
      counts: null,
      rows: rowsOf(page, labels),
      days: [],
      nextCursor: null,
      roundSummaryBuildId: rows.roundSummary?.buildId ?? null,
      replayBuild: valued.replayBuild,
    };
  }

  /** 쪽에 든 공고를 장부 값으로 편다. 창은 그 공고들의 개찰 시각으로 좁힌다(`pageWindow`). */
  private async labels(context: ListContext, page: readonly ResultTallyAuction[]): Promise<ReadonlyMap<bigint, LedgerAuctionRecord>> {
    const window = pageWindow(page);
    if (window === null) return new Map();
    const auctions = await this.snapshot.run((handle) => readLedgerAuctions(handle, this.ledgerRows, {
      window,
      auctionAttemptIds: page.map((auction) => auction.auctionAttemptId),
      selected: context.selected,
    }));
    return new Map(auctions.map((auction) => [auction.auctionAttemptId, auction]));
  }
}

function matchesFilters(auction: ResultTallyAuction, input: ListMyResultAuctionsInput): boolean {
  if (input.result !== null && auctionResultOf(auction.entries) !== input.result) return false;
  if (input.compare !== null && !matchesCompare(compareKindOf(auction.entries, input.compare.method), input.compare.filter)) return false;
  return true;
}

/** 칸에서 쪽의 공고를 쪽 순서대로 고른다. */
function pickAuctions(auctions: Iterable<ResultTallyAuction>, ids: readonly bigint[]): ResultTallyAuction[] {
  const byId = new Map<bigint, ResultTallyAuction>();
  for (const auction of auctions) byId.set(auction.auctionAttemptId, auction);
  return ids.flatMap((id) => {
    const auction = byId.get(id);
    return auction === undefined ? [] : [auction];
  });
}

/** 장부 읽기가 다른 스냅샷이라 그 사이 사라진 공고는 싣지 않는다 — 비운 값으로 채우지 않는다(AGENTS 3). */
function rowsOf(page: readonly ResultTallyAuction[], labels: ReadonlyMap<bigint, LedgerAuctionRecord>): ResultAuctionRowRecord[] {
  return page.flatMap((auction) => {
    const ledger = labels.get(auction.auctionAttemptId);
    return ledger === undefined ? [] : [resultAuctionRowOf(auction, ledger)];
  });
}
