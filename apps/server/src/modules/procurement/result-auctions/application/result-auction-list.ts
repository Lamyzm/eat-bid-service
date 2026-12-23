/**
 * @module 책임: 결과 공고 목록의 규칙 — 방식 하나로 견준 공고의 갈래(그 방식 값만·내 값만·둘 다 낙찰), 결과·비교 거름, 찾기 낱말 맞추기, 공고
 * 단위 결과 건수와 방식 넷의 비교 건수, 쪽에 든 날의 날짜별 수 — 를 소유한다(PDR-0038 결정 9, #1244).
 *
 * 공고를 고르는 일은 결과 기간 셈 칸(`ResultTallies`)이, 공고 결과와 대표 값은 `auction-representative`가 한다. 같은 칸·같은 규칙을 쓰므로 같은
 * 구간이면 건수가 결과 기간 집계의 갈래 수, 비교 건수가 값 방식 집계의 숫자와 맞는다.
 */
import type { KstDate } from "../../domain/kst-day";
import { REPLAY_NOT_COMPUTED, type LedgerReplay } from "../../application/auction-ledger-replay";
import { auctionResultOf } from "../../application/auction-representative";
import type { MyAuctionLedgerResult } from "../../application/my-auction-ledger-result";
import type { ReplayPick } from "../../application/replay-comparison";
import type { ResultTallyAuction, ResultTallyEntry } from "../../application/result-period-tally";

/** 비교 거름이다. 공개 계약 `RESULT_AUCTION_COMPARES`와 같다. */
export type ResultAuctionCompare = "replay-only" | "mine-only" | "both" | "differs";

/** 방식 넷의 순서다. 공개 계약 `VALUE_METHODS`와 같다. */
export const RESULT_AUCTION_PICKS: readonly ReplayPick[] = ["selected", "k2", "b0", "v6"];

/** 방식 하나로 견준 공고의 갈래다. 그 방식 값이 하나도 없으면 견준 공고가 아니다(`not-compared`). */
export type CompareKind = "replay-only" | "mine-only" | "both" | "neither" | "not-compared";

export function pickedReplay(entry: ResultTallyEntry, pick: ReplayPick): LedgerReplay {
  return pick === "selected" ? entry.replay : entry.models?.get(pick) ?? REPLAY_NOT_COMPUTED;
}

/**
 * 공고 하나를 방식 하나로 견준 갈래다. 내 값 낙찰은 내 사업장 어느 곳이든 실제로 낙찰한 것이고, 그 방식 낙찰은 사업장 값 가운데 하나라도 그 값이면
 * 낙찰인 것이다 — 값 방식 집계(`comparisonsOf`)와 같은 판정이다.
 */
export function compareKindOf(entries: readonly ResultTallyEntry[], pick: ReplayPick): CompareKind {
  const valued = entries.flatMap((entry) => {
    const replay = pickedReplay(entry, pick);
    return replay.state === "value" ? [replay] : [];
  });
  if (valued.length === 0) return "not-compared";
  const replayWon = valued.some((replay) => replay.won);
  const mineWon = entries.some((entry) => entry.result === "won");
  if (replayWon && mineWon) return "both";
  if (replayWon) return "replay-only";
  return mineWon ? "mine-only" : "neither";
}

/** 비교 거름에 맞는 갈래인가다. `differs`는 그 방식 값만 낙찰과 내 값만 낙찰이다(화면의 `결과가 달라진 공고`). */
export function matchesCompare(kind: CompareKind, filter: ResultAuctionCompare): boolean {
  return filter === "differs" ? kind === "replay-only" || kind === "mine-only" : kind === filter;
}

/** 찾을 칸이다. 학교·기관 이름, 공고 제목, 공고번호, 품목이다. */
export interface SearchableAuction {
  readonly organizationLabel: string | null;
  readonly title: string | null;
  readonly displayBidNo: string | null;
  readonly itemLabel: string | null;
}

/** 빈칸으로 나눈 낱말이 모두 어느 칸에든 들어 있으면 맞는다. 대소문자는 가리지 않는다. 낱말이 없으면 모두 맞는다. */
export function matchesSearch(auction: SearchableAuction, query: string): boolean {
  const words = query.toLocaleLowerCase("ko-KR").split(/\s+/u).filter((word) => word.length > 0);
  const fields = [auction.organizationLabel, auction.title, auction.displayBidNo, auction.itemLabel]
    .flatMap((field) => field === null ? [] : [field.toLocaleLowerCase("ko-KR")]);
  return words.every((word) => fields.some((field) => field.includes(word)));
}

export interface ResultAuctionCounts {
  readonly total: number;
  readonly won: number;
  readonly aboveFloor: number;
  readonly belowFloor: number;
  readonly failed: number;
  readonly unknown: number;
  readonly rosterPending: number;
}

export interface ResultAuctionCompareCounts {
  readonly method: ReplayPick;
  readonly compared: number;
  readonly replayOnly: number;
  readonly mineOnly: number;
  readonly both: number;
}

const COUNT_FIELD: Readonly<Record<MyAuctionLedgerResult, Exclude<keyof ResultAuctionCounts, "total">>> = {
  won: "won",
  "above-floor": "aboveFloor",
  "below-floor": "belowFloor",
  failed: "failed",
  unknown: "unknown",
  "roster-pending": "rosterPending",
};

/** 공고 단위 결과 건수다. 여섯 갈래의 합이 `total`이다. */
export function countsOf(auctions: readonly ResultTallyAuction[]): ResultAuctionCounts {
  const counts = { total: 0, won: 0, aboveFloor: 0, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0 };
  for (const { entries } of auctions) {
    counts.total += 1;
    counts[COUNT_FIELD[auctionResultOf(entries)]] += 1;
  }
  return counts;
}

/** 방식 넷의 비교 건수다. 견준 공고 안에서 센다. */
export function compareCountsOf(auctions: readonly ResultTallyAuction[]): ResultAuctionCompareCounts[] {
  return RESULT_AUCTION_PICKS.map((method) => {
    const counts = { method, compared: 0, replayOnly: 0, mineOnly: 0, both: 0 };
    for (const { entries } of auctions) {
      const kind = compareKindOf(entries, method);
      if (kind === "not-compared") continue;
      counts.compared += 1;
      if (kind === "replay-only") counts.replayOnly += 1;
      if (kind === "mine-only") counts.mineOnly += 1;
      if (kind === "both") counts.both += 1;
    }
    return counts;
  });
}

/**
 * 쪽에 든 날마다 거른 목록의 그날 전체 공고 수와 낙찰 수다. 쪽 경계에서 갈린 날도 그날 전체를 세어 날짜 머리가 쪽마다 바뀌지 않게 한다. 늦은 날부터다.
 */
export function daysOf(filtered: readonly ResultTallyAuction[], page: readonly ResultTallyAuction[]): { readonly day: KstDate; readonly auctions: number; readonly won: number }[] {
  const wanted = new Set(page.flatMap(({ entries }) => entries[0] === undefined ? [] : [entries[0].day]));
  const byDay = new Map<KstDate, { auctions: number; won: number }>();
  for (const { entries } of filtered) {
    const day = entries[0]?.day;
    if (day === undefined || !wanted.has(day)) continue;
    const count = byDay.get(day) ?? { auctions: 0, won: 0 };
    count.auctions += 1;
    if (auctionResultOf(entries) === "won") count.won += 1;
    byDay.set(day, count);
  }
  return [...byDay].sort(([left], [right]) => right.localeCompare(left)).map(([day, count]) => ({ day, ...count }));
}

/** 개찰 늦은 순, 같은 시각이면 공고 id 큰 순이다. 개찰 시각을 모르는 칸은 맨 뒤다. */
export function latestFirst(left: ResultTallyAuction, right: ResultTallyAuction): number {
  const leftAt = left.entries[0]?.openedAt?.epochMilliseconds ?? Number.NEGATIVE_INFINITY;
  const rightAt = right.entries[0]?.openedAt?.epochMilliseconds ?? Number.NEGATIVE_INFINITY;
  if (leftAt !== rightAt) return rightAt > leftAt ? 1 : -1;
  return left.auctionAttemptId === right.auctionAttemptId ? 0 : left.auctionAttemptId < right.auctionAttemptId ? 1 : -1;
}
