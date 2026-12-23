/**
 * @module 책임: 결과 공고 목록 — 요청 계정의 고른 사업장들이 고른 달 구간에 넣은 공고를 결과 기간 셈 칸에서 골라 찾기·결과·비교 거름을 걸고,
 * 공고 한 줄씩 쪽으로 펴며, 공고 단위 건수(opt-in)와 날짜별 수를 내는 use case를 소유한다(PDR-0038 결정 9, #1244).
 *
 * 읽기를 필요한 만큼만 한다. 기관 이름·제목·품목은 찾기가 있을 때만 구간 전체에서 읽고 아니면 쪽에 든 공고만 읽는다. 재생 값은 비교 거름이나
 * 건수를 물었을 때만 구간 전체에서 묻고 아니면 쪽에 든 공고만 묻는다 — 닫힌 칸과 다음 쪽 읽기가 기간 전체를 방식 넷으로 다시 세지 않게 한다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { KstDate } from "../../domain/kst-day";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { RESULT_PERIODS_CALCULATION_VERSION, RESULT_PERIODS_FIRST_MONTH, servedSpan, type ResultPeriodsRange } from "../../application/get-my-result-periods";
import type { MyLedgerBusiness } from "../../application/my-auction-ledger";
import type { MyAuctionLedgerReader } from "../../application/my-auction-ledger-reader";
import type { MyAuctionLedgerResult } from "../../application/my-auction-ledger-result";
import { readLedgerAuctions, type LedgerAuctionRecord } from "../../application/my-ledger-auctions";
import { resultWindow, spanThrough, type MyResultRowsRecord, type MyResultTallyReader } from "../../application/my-result-tallies";
import { auctionResultOf } from "../../application/auction-representative";
import type { ReplayPick } from "../../application/replay-comparison";
import type { ResultSpan, ResultTallyAuction } from "../../application/result-period-tally";
import {
  compareCountsOf,
  compareKindOf,
  countsOf,
  daysOf,
  latestFirst,
  matchesCompare,
  matchesSearch,
  type ResultAuctionCompare,
  type ResultAuctionCompareCounts,
  type ResultAuctionCounts,
} from "./result-auction-list";
import { resultAuctionRowOf, type ResultAuctionRowRecord } from "./result-auction-row";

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
  readonly span: ResultSpan;
  readonly asOf: Temporal.Instant;
  readonly selected: readonly MyLedgerBusiness[];
}

export class ListMyResultAuctions {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly tallies: MyResultTallyReader,
    private readonly ledgerRows: MyAuctionLedgerReader,
    private readonly clock: Clock,
  ) {}

  execute(input: ListMyResultAuctionsInput): Effect.Effect<MyResultAuctionsRecord, ListMyResultAuctionsFailure> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden || cause instanceof ResultAuctionCursorUnknown
        ? cause
        : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: ListMyResultAuctionsInput): Promise<MyResultAuctionsRecord> {
    // 요청당 한 번 읽는다. 창의 끝과 이번 달이 같은 시각을 쓴다(AGENTS 17).
    const { asOf, span: record } = spanThrough(RESULT_PERIODS_FIRST_MONTH, this.clock);
    const span = servedSpan(record, input.range);
    // 공고 고르기·결과 말은 결과 기간 집계와 같은 칸이다. 소유 판정(403)도 여기서 먼저 한다.
    const rows = await this.tallies.readRows(this.snapshot, { workspaceId: input.workspaceId, businessIds: input.businessIds, span, asOf });
    const context: ListContext = { span, asOf, selected: rows.selected };
    if (input.ids !== null) return this.reread(rows, context, new Set(input.ids));

    // 비교 거름과 건수는 구간 전체의 재생 값이 있어야 센다. 둘 다 없으면 쪽을 정한 뒤 그 공고만 묻는다.
    const replayAll = input.compare !== null || input.withCounts;
    const whole = await this.tallies.tallyOf(rows, replayAll ? { withModels: true } : { replayFor: new Set() });
    let auctions = [...whole.tallies.auctions(span)].sort(latestFirst);
    let labels: ReadonlyMap<bigint, LedgerAuctionRecord> | null = null;
    if (input.search !== null) {
      const search = input.search;
      labels = await this.labels(context, auctions.map((auction) => auction.auctionAttemptId));
      auctions = auctions.filter((auction) => {
        const ledger = labels?.get(auction.auctionAttemptId);
        return ledger !== undefined && matchesSearch(ledger, search);
      });
    }
    const filtered = auctions.filter((auction) => matchesFilters(auction, input));
    const start = input.cursor === null ? 0 : filtered.findIndex((auction) => auction.auctionAttemptId === input.cursor) + 1;
    if (start === 0 && input.cursor !== null) throw new ResultAuctionCursorUnknown();
    const pageIds = filtered.slice(start, start + RESULT_AUCTIONS_PAGE_SIZE).map((auction) => auction.auctionAttemptId);
    const valued = replayAll ? whole : await this.tallies.tallyOf(rows, { withModels: true, replayFor: new Set(pageIds) });
    const page = pickAuctions(valued.tallies.auctions(span), pageIds);
    const pageLabels = labels ?? await this.labels(context, pageIds);
    const last = pageIds.at(-1);
    return {
      asOf,
      calculationVersion: RESULT_AUCTIONS_CALCULATION_VERSION,
      span,
      counts: input.withCounts ? { results: countsOf(auctions), compare: compareCountsOf(auctions) } : null,
      rows: rowsOf(page, pageLabels),
      days: daysOf(filtered, page),
      nextCursor: last !== undefined && start + pageIds.length < filtered.length ? last : null,
      roundSummaryBuildId: rows.roundSummaryBuildId,
      replayBuild: valued.replayBuild,
    };
  }

  /** 고른 공고만 다시 읽는다. 구간 안에서 내 사업장이 넣은 공고만 싣고 쪽은 없다. */
  private async reread(rows: MyResultRowsRecord, context: ListContext, wanted: ReadonlySet<bigint>): Promise<MyResultAuctionsRecord> {
    const valued = await this.tallies.tallyOf(rows, { withModels: true, replayFor: wanted });
    const page = [...valued.tallies.auctions(context.span)].filter((auction) => wanted.has(auction.auctionAttemptId)).sort(latestFirst);
    const labels = await this.labels(context, page.map((auction) => auction.auctionAttemptId));
    return {
      asOf: context.asOf,
      calculationVersion: RESULT_AUCTIONS_CALCULATION_VERSION,
      span: context.span,
      counts: null,
      rows: rowsOf(page, labels),
      days: [],
      nextCursor: null,
      roundSummaryBuildId: rows.roundSummaryBuildId,
      replayBuild: valued.replayBuild,
    };
  }

  private async labels(context: ListContext, ids: readonly bigint[]): Promise<ReadonlyMap<bigint, LedgerAuctionRecord>> {
    const auctions = await this.snapshot.run((handle) => readLedgerAuctions(handle, this.ledgerRows, {
      window: resultWindow(context.span, context.asOf),
      auctionAttemptIds: ids,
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
