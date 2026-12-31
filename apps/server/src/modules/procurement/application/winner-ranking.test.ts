import { describe, expect, test } from "bun:test";

import { baseRelativeBidRate, canonicalDecimal, krw } from "@eatbid/domain";

import { LongComputation } from "../../../platform/event-loop/long-computation";
import { kstMonth, type KstMonth } from "../domain/kst-month";
import type { ResultAuctionWinner } from "./result-period-tally";
import { cumulativeRanking, medianAboveFloorOf, rankedWinners, winnerCounts, WINNER_RANKING_CUMULATIVE_MONTHS } from "./winner-ranking";

const work = new LongComputation();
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

  test("달마다 누적 순위는 구간 첫 달부터 세고 선 그림 수는 상위에 든 업체와 고른 사업장의 업체마다 달 순서로 싣는다", async () => {
    const months: KstMonth[] = ["2026-09", "2026-10", "2026-11"].map(kstMonth);
    const auctions = [won("2026-09", 2n), won("2026-10", 1n), won("2026-10", 1n), won("2026-11", 2n), won("2026-11", 2n)];

    const cumulative = await cumulativeRanking(work, { months, auctions, labels, alsoParties: [5n] });

    expect(cumulative.months.map(({ month, top }) => [month as string, top.map((rank) => `${rank.rank}:${rank.supplierPartyId}:${rank.auctionCount}`)])).toEqual([
      ["2026-09", ["1:2:1"]],
      ["2026-10", ["1:1:2", "2:2:1"]],
      ["2026-11", ["1:2:3", "2:1:2"]],
    ]);
    expect(cumulative.series).toEqual([
      { supplierPartyId: 2n, counts: [1, 1, 3], ranks: [1, 2, 1] },
      { supplierPartyId: 1n, counts: [0, 2, 2], ranks: [null, 1, 2] },
      // 고른 사업장의 업체는 낙찰이 없어도 선을 그릴 수 있게 0으로 싣고, 순위는 낙찰 전이라 없다.
      { supplierPartyId: 5n, counts: [0, 0, 0], ranks: [null, null, null] },
    ]);
  });

  test("구간이 24달보다 길면 마지막 24달만 싣고 누적은 구간 첫 달부터 센다", async () => {
    const months = Array.from({ length: 30 }, (_, index) => kstMonth(`${2024 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`));
    const cumulative = await cumulativeRanking(work, { months, auctions: [won("2024-01", 1n), won("2026-06", 1n)], labels, alsoParties: [] });

    expect(cumulative.months).toHaveLength(WINNER_RANKING_CUMULATIVE_MONTHS);
    expect(cumulative.months[0]?.month).toBe(kstMonth("2024-07"));
    expect(cumulative.months[0]?.top).toEqual([{ rank: 1, supplierPartyId: 1n, auctionCount: 1 }]);
    expect(cumulative.series).toEqual([{ supplierPartyId: 1n, counts: [...Array(23).fill(1), 2], ranks: Array(24).fill(1) }]);
  });

  test("오래 걸리는 달마다 다른 요청에 차례를 주고, 이름 순서를 매기는 정렬도 달마다 세는 일과 잇지 않는다", async () => {
    let turns = 0;
    /** 줄마다 조각이 끝난 것으로 본다. */
    const slow = new class extends LongComputation {
      override due() { return true; }
      override async turn() { turns += 1; }
    }();
    const months = ["2026-08", "2026-09", "2026-10"].map(kstMonth);
    await cumulativeRanking(slow, { months, auctions: months.map((month) => won(month, 1n)), labels, alsoParties: [] });
    // 달마다 세기, 정렬 앞, 달마다 순위 내기다.
    expect(turns).toBe(months.length + 1 + months.length);
  });

  test("상위 10 밖에 있는 내 사업장도 달마다 그 달까지 낙찰한 업체 전체 가운데의 순위를 싣는다", async () => {
    // 업체 101~112가 9월에 2건씩, 내 업체 5가 10월에 1건이다. 10월 순위는 12곳 뒤 13위다.
    const auctions = [
      ...Array.from({ length: 12 }, (_, index) => [won("2026-09", BigInt(101 + index)), won("2026-09", BigInt(101 + index))]).flat(),
      won("2026-10", 5n),
    ];
    const cumulative = await cumulativeRanking(work, { months: ["2026-09", "2026-10"].map(kstMonth), auctions, labels: new Map(), alsoParties: [5n] });

    expect(cumulative.months[1]?.top).toHaveLength(10);
    expect(cumulative.months[1]?.top.some((rank) => rank.supplierPartyId === 5n)).toBe(false);
    expect(cumulative.series.find((series) => series.supplierPartyId === 5n)).toEqual({ supplierPartyId: 5n, counts: [0, 1], ranks: [null, 13] });
  });

  test("이름이 같은 두 업체는 업체 id마다 따로 센다", () => {
    const sameName = new Map<bigint, string | null>([[21n, "가나푸드"], [22n, "가나푸드"]]);
    const ranked = rankedWinners(winnerCounts([won("2026-11", 21n), won("2026-11", 22n), won("2026-11", 22n)]), sameName);

    expect(ranked.map((rank) => [rank.rank, rank.supplierPartyId, rank.auctionCount])).toEqual([[1, 22n, 2], [2, 21n, 1]]);
  });

  test("하한 대비 낙찰 값의 가운데 값은 아래쪽 가운데이고 하한이나 낙찰 값을 모르는 공고는 표본에서 뺀다", () => {
    const value = (rate: string) => ({ rate: baseRelativeBidRate(canonicalDecimal(rate, 4)), amount: krw(canonicalDecimal("1000.00", 2)) });
    const auction = (floor: string | null, winning: string | null) => ({ floor: floor === null ? null : value(floor), winning: winning === null ? null : value(winning) });

    // 차는 0.5000·0.1200·1.0000·0.3000이다. 짝수 개라 두 가운데(0.3000·0.5000) 중 작은 쪽이다.
    const median = medianAboveFloorOf([
      auction("89.1000", "89.6000"),
      auction("89.1000", "89.2200"),
      auction("89.1000", "90.1000"),
      auction("89.1000", "89.4000"),
      auction(null, "90.0000"),
      auction("89.1000", null),
    ]);
    expect([median.median as string | null, median.count]).toEqual(["0.3000", 4]);
    expect(medianAboveFloorOf([auction(null, null)])).toEqual({ median: null, count: 0 });
  });
});
