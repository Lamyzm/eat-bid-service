/**
 * @module 책임: 낙찰 업체 순위의 규칙 — 공고마다 낙찰 업체를 업체 id로 세기, 같은 수면 같은 순위(1, 2, 2, 4)와 그 안의 순서, 달마다 누적 순위와
 * 선 그림 수 — 를 소유한다(PDR-0038 결정 9, #1242). 공고를 고르는 일(어느 사업장이 넣은 어느 공고인지)은 기간 셈 칸(`ResultTallies`)이 한다.
 */
import type { KstMonth } from "../domain/kst-month";
import type { ResultAuctionWinner } from "./result-period-tally";

/** 상위 업체 수다. 공개 계약 `maxWinnerRankingTop`과 같다. */
export const WINNER_RANKING_TOP = 12;
/** 누적 순위가 달마다 싣는 업체 수다. 공개 계약 `maxWinnerRankingCumulativeTop`과 같다. */
export const WINNER_RANKING_CUMULATIVE_TOP = 10;
/** 누적 순위가 싣는 달 수다. 공개 계약 `maxWinnerRankingCumulativeMonths`와 같다. */
export const WINNER_RANKING_CUMULATIVE_MONTHS = 24;

export interface WinnerRankRecord {
  readonly rank: number;
  readonly supplierPartyId: bigint;
  readonly auctionCount: number;
}

/** 이름은 같은 수 안의 순서에만 쓴다. 이름이 없는 업체는 이름 있는 업체 뒤다. */
export type WinnerLabels = ReadonlyMap<bigint, string | null>;

const collator = new Intl.Collator("ko");

/**
 * 업체마다 센 수를 순위로 편다. 수가 많은 순, 같은 수면 이름순, 그다음 업체 id순이다 — 같은 요청이 늘 같은 순서를 낸다. 같은 수면 같은
 * 순위이고 다음 순위는 그만큼 건너뛴다(1, 2, 2, 4). 이름은 정체성이 아니라 순서에만 쓴다(AGENTS 2).
 */
export function rankedWinners(counts: ReadonlyMap<bigint, number>, labels: WinnerLabels): WinnerRankRecord[] {
  const ordered = [...counts]
    .filter(([, count]) => count > 0)
    .sort(([leftId, left], [rightId, right]) => right - left || byLabel(labels.get(leftId) ?? null, labels.get(rightId) ?? null) || compareId(leftId, rightId));
  let rank = 0;
  let previous = -1;
  return ordered.map(([supplierPartyId, auctionCount], index) => {
    if (auctionCount !== previous) {
      rank = index + 1;
      previous = auctionCount;
    }
    return { rank, supplierPartyId, auctionCount };
  });
}

function byLabel(left: string | null, right: string | null): number {
  if (left === right) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return collator.compare(left, right);
}

function compareId(left: bigint, right: bigint): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

/** 공고마다 낙찰 업체를 센다. 낙찰 업체를 모르는 공고는 세지 않는다. */
export function winnerCounts(auctions: readonly ResultAuctionWinner[]): Map<bigint, number> {
  const counts = new Map<bigint, number>();
  for (const { winnerPartyId } of auctions) {
    if (winnerPartyId !== null) counts.set(winnerPartyId, (counts.get(winnerPartyId) ?? 0) + 1);
  }
  return counts;
}

export interface WinnerRankingCumulativeRecord {
  readonly months: readonly { readonly month: KstMonth; readonly top: readonly WinnerRankRecord[] }[];
  readonly series: readonly { readonly supplierPartyId: bigint; readonly counts: readonly number[] }[];
}

/**
 * 달마다 그 달까지의 누적 순위다. 누적은 구간 첫 달부터 세고, 싣는 달은 마지막 `WINNER_RANKING_CUMULATIVE_MONTHS`달이다. 선 그림 수(`series`)는
 * 실은 달 가운데 어느 달이든 상위에 든 업체와 `alsoParties`(고른 사업장의 업체)의 달마다 누적 수다 — 화면은 이 수만 그린다.
 */
export function cumulativeRanking(input: {
  readonly months: readonly KstMonth[];
  readonly auctions: readonly ResultAuctionWinner[];
  readonly labels: WinnerLabels;
  readonly alsoParties: readonly bigint[];
}): WinnerRankingCumulativeRecord {
  const byMonth = new Map<KstMonth, bigint[]>();
  for (const { month, winnerPartyId } of input.auctions) {
    if (winnerPartyId !== null) byMonth.set(month, [...byMonth.get(month) ?? [], winnerPartyId]);
  }
  const running = new Map<bigint, number>();
  const snapshots: { readonly month: KstMonth; readonly counts: ReadonlyMap<bigint, number> }[] = [];
  for (const month of input.months) {
    for (const winner of byMonth.get(month) ?? []) running.set(winner, (running.get(winner) ?? 0) + 1);
    snapshots.push({ month, counts: new Map(running) });
  }
  const shown = snapshots.slice(-WINNER_RANKING_CUMULATIVE_MONTHS);
  const months = shown.map(({ month, counts }) => ({ month, top: rankedWinners(counts, input.labels).slice(0, WINNER_RANKING_CUMULATIVE_TOP) }));
  const parties = [...new Set([...months.flatMap((month) => month.top.map((rank) => rank.supplierPartyId)), ...input.alsoParties])];
  return {
    months,
    series: parties.map((supplierPartyId) => ({ supplierPartyId, counts: shown.map(({ counts }) => counts.get(supplierPartyId) ?? 0) })),
  };
}
