/**
 * @module 책임: 낙찰 업체 순위의 규칙 — 공고마다 낙찰 업체를 업체 id로 세기, 같은 수면 같은 순위(1, 2, 2, 4)와 그 안의 순서, 달마다 누적 순위와
 * 선 그림 수 — 를 소유한다(PDR-0038 결정 9, #1242). 공고를 고르는 일(어느 사업장이 넣은 어느 공고인지)은 기간 셈 칸(`ResultTallies`)이 한다.
 */
import type { LongComputation } from "../../../platform/event-loop/long-computation";
import type { KstMonth } from "../domain/kst-month";
import { rateDifference, type PercentagePointDifference } from "../domain/percentage-point-difference";
import type { LedgerValue } from "./auction-ledger-row";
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
  return rankedBy(counts, labelOrder(counts.keys(), labels));
}

/** 같은 수 안의 순서다. 한글 이름을 견주는 일이 느려, 달마다 순위를 내는 쪽이 한 번만 정해 두고 쓴다. */
function labelOrder(parties: Iterable<bigint>, labels: WinnerLabels): ReadonlyMap<bigint, number> {
  const ordered = [...parties].sort((left, right) => byLabel(labels.get(left) ?? null, labels.get(right) ?? null) || compareId(left, right));
  return new Map(ordered.map((party, position) => [party, position]));
}

function rankedBy(counts: ReadonlyMap<bigint, number>, order: ReadonlyMap<bigint, number>): WinnerRankRecord[] {
  const ordered = [...counts]
    .filter(([, count]) => count > 0)
    .sort(([leftId, left], [rightId, right]) => right - left || (order.get(leftId) ?? 0) - (order.get(rightId) ?? 0));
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
  /** `counts`·`ranks`는 `months`와 같은 달 순서다. `ranks`는 그 달까지 낙찰한 업체 전체 가운데의 순위이고 첫 낙찰 전 달은 null이다. */
  readonly series: readonly { readonly supplierPartyId: bigint; readonly counts: readonly number[]; readonly ranks: readonly (number | null)[] }[];
}

/**
 * 달마다 그 달까지의 누적 순위다. 누적은 구간 첫 달부터 세고, 싣는 달은 마지막 `WINNER_RANKING_CUMULATIVE_MONTHS`달이다. 선 그림 수(`series`)는
 * 실은 달 가운데 어느 달이든 상위에 든 업체와 `alsoParties`(고른 사업장의 업체)의 달마다 누적 수와 순위다 — 상위 10 밖에 있는 내 사업장의 그 달
 * 순위(홈 펼침의 `24위 14건`)를 화면이 셀 수 없으므로 서버가 같은 순위 규칙(`rankedWinners`)으로 낸다.
 */
export async function cumulativeRanking(work: LongComputation, input: {
  readonly months: readonly KstMonth[];
  readonly auctions: readonly ResultAuctionWinner[];
  readonly labels: WinnerLabels;
  readonly alsoParties: readonly bigint[];
}): Promise<WinnerRankingCumulativeRecord> {
  const byMonth = new Map<KstMonth, bigint[]>();
  for (const { month, winnerPartyId } of input.auctions) {
    if (winnerPartyId === null) continue;
    const winners = byMonth.get(month);
    if (winners === undefined) byMonth.set(month, [winnerPartyId]);
    else winners.push(winnerPartyId);
  }
  const running = new Map<bigint, number>();
  const snapshots: { readonly month: KstMonth; readonly counts: ReadonlyMap<bigint, number> }[] = [];
  for (const month of input.months) {
    if (work.due()) await work.turn();
    for (const winner of byMonth.get(month) ?? []) running.set(winner, (running.get(winner) ?? 0) + 1);
    snapshots.push({ month, counts: new Map(running) });
  }
  if (work.due()) await work.turn();
  const order = labelOrder(running.keys(), input.labels);
  const shown = await work.map(snapshots.slice(-WINNER_RANKING_CUMULATIVE_MONTHS), ({ month, counts }) => {
    const ranked = rankedBy(counts, order);
    return { month, counts, ranked, rankOf: new Map(ranked.map((rank) => [rank.supplierPartyId, rank.rank])) };
  });
  const months = shown.map(({ month, ranked }) => ({ month, top: ranked.slice(0, WINNER_RANKING_CUMULATIVE_TOP) }));
  const parties = [...new Set([...months.flatMap((month) => month.top.map((rank) => rank.supplierPartyId)), ...input.alsoParties])];
  return {
    months,
    series: parties.map((supplierPartyId) => ({
      supplierPartyId,
      counts: shown.map(({ counts }) => counts.get(supplierPartyId) ?? 0),
      // 낙찰이 0건인 달은 순위가 없다(`rankedWinners`가 0건 업체를 세지 않는다).
      ranks: shown.map(({ rankOf }) => rankOf.get(supplierPartyId) ?? null),
    })),
  };
}

/**
 * 낙찰 값이 하한보다 몇 %p 위였는지의 가운데 값과 그 표본 수다(결과 펼침 머리의 `낙찰값은 하한보다 가운데 … %p 위`). 하한이나 낙찰 값을 모르는
 * 공고는 빼고 센다. 가운데 값은 저장소의 다른 가운데 값과 같은 아래쪽 가운데(`percentile_disc(0.5)`, `lowerMedian`)다 — 짝수 개면 두 가운데 중
 * 작은 쪽이라 늘 실제 공고 하나의 차다. 표본이 없으면 null이다.
 */
export function medianAboveFloorOf(auctions: readonly { readonly floor: LedgerValue | null; readonly winning: LedgerValue | null }[]): {
  readonly median: PercentagePointDifference | null;
  readonly count: number;
} {
  const gaps = auctions
    .flatMap(({ floor, winning }) => floor === null || winning === null ? [] : [rateDifference(winning.rate, floor.rate)])
    .sort((left, right) => compareDifference(left, right));
  return { median: gaps[Math.ceil(gaps.length / 2) - 1] ?? null, count: gaps.length };
}

/** 소수 넷째 고정 글이라 점을 뺀 정수로 견준다(`-0.1234` → -1234). */
function compareDifference(left: PercentagePointDifference, right: PercentagePointDifference): number {
  const a = BigInt(left.replace(".", ""));
  const b = BigInt(right.replace(".", ""));
  return a === b ? 0 : a < b ? -1 : 1;
}
