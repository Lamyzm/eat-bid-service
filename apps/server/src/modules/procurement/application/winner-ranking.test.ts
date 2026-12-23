import { describe, expect, test } from "bun:test";

import { kstMonth, type KstMonth } from "../domain/kst-month";
import type { ResultAuctionWinner } from "./result-period-tally";
import { cumulativeRanking, rankedWinners, winnerCounts, WINNER_RANKING_CUMULATIVE_MONTHS } from "./winner-ranking";

const labels = new Map<bigint, string | null>([[1n, "다나식품"], [2n, "가나푸드"], [3n, "나라상회"], [4n, null], [5n, "라온유통"]]);

let nextAuction = 9000n;
const won = (month: string, winner: bigint | null): ResultAuctionWinner => ({ month: kstMonth(month), auctionAttemptId: (nextAuction += 1n), winnerPartyId: winner });

describe("낙찰 업체 순위 규칙", () => {
  test("같은 수면 같은 순위이고 다음 순위는 그만큼 건너뛴다(1, 2, 2, 4)", () => {
    const ranked = rankedWinners(new Map([[1n, 5], [2n, 3], [3n, 3], [5n, 1]]), labels);

    expect(ranked.map((rank) => [rank.rank, rank.supplierPartyId, rank.auctionCount])).toEqual([[1, 1n, 5], [2, 2n, 3], [2, 3n, 3], [4, 5n, 1]]);
  });

  test("같은 수 안에서는 이름순이고 이름이 없는 업체는 뒤, 그다음 업체 id순이다", () => {
    const ranked = rankedWinners(new Map([[4n, 2], [3n, 2], [2n, 2], [9n, 2]]), labels);

    // 가나푸드(2) < 나라상회(3) < 이름 없음(4, 9)은 id순이다.
    expect(ranked.map((rank) => rank.supplierPartyId)).toEqual([2n, 3n, 4n, 9n]);
    expect(ranked.every((rank) => rank.rank === 1)).toBe(true);
  });

  test("낙찰 업체를 모르는 공고는 세지 않는다", () => {
    expect([...winnerCounts([won("2026-10", 1n), won("2026-10", null), won("2026-11", 1n), won("2026-11", 2n)])]).toEqual([[1n, 2], [2n, 1]]);
  });

  test("달마다 누적 순위는 구간 첫 달부터 세고 선 그림 수는 상위에 든 업체와 고른 사업장의 업체마다 달 순서로 싣는다", () => {
    const months: KstMonth[] = ["2026-09", "2026-10", "2026-11"].map(kstMonth);
    const auctions = [won("2026-09", 2n), won("2026-10", 1n), won("2026-10", 1n), won("2026-11", 2n), won("2026-11", 2n)];

    const cumulative = cumulativeRanking({ months, auctions, labels, alsoParties: [5n] });

    expect(cumulative.months.map(({ month, top }) => [month as string, top.map((rank) => `${rank.rank}:${rank.supplierPartyId}:${rank.auctionCount}`)])).toEqual([
      ["2026-09", ["1:2:1"]],
      ["2026-10", ["1:1:2", "2:2:1"]],
      ["2026-11", ["1:2:3", "2:1:2"]],
    ]);
    expect(cumulative.series).toEqual([
      { supplierPartyId: 2n, counts: [1, 1, 3] },
      { supplierPartyId: 1n, counts: [0, 2, 2] },
      // 고른 사업장의 업체는 낙찰이 없어도 선을 그릴 수 있게 0으로 싣는다.
      { supplierPartyId: 5n, counts: [0, 0, 0] },
    ]);
  });

  test("구간이 24달보다 길면 마지막 24달만 싣고 누적은 구간 첫 달부터 센다", () => {
    const months = Array.from({ length: 30 }, (_, index) => kstMonth(`${2024 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`));
    const cumulative = cumulativeRanking({ months, auctions: [won("2024-01", 1n), won("2026-06", 1n)], labels, alsoParties: [] });

    expect(cumulative.months).toHaveLength(WINNER_RANKING_CUMULATIVE_MONTHS);
    expect(cumulative.months[0]?.month).toBe(kstMonth("2024-07"));
    expect(cumulative.months[0]?.top).toEqual([{ rank: 1, supplierPartyId: 1n, auctionCount: 1 }]);
    expect(cumulative.series).toEqual([{ supplierPartyId: 1n, counts: [...Array(23).fill(1), 2] }]);
  });
});
