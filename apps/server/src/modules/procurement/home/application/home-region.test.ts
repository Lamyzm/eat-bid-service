import { describe, expect, test } from "bun:test";

import { homeSidoTallyOf } from "./home-region";

const fact = (auctionAttemptId: bigint, auctionSidoId: bigint | null, supplierPartyId = 1n) => ({ auctionAttemptId, auctionSidoId, supplierPartyId });

describe("넣은 공고가 가장 많은 공고지역 시도", () => {
  test("수가 같으면 코드값 id가 작은 시도를 골라 줄 순서와 상관없이 같은 답을 낸다", () => {
    const facts = [fact(11n, 48n), fact(12n, 26n), fact(13n, 48n), fact(14n, 26n)];

    expect(homeSidoTallyOf(facts, [1n])).toEqual({ sidoId: 26n, auctionCount: 2, countedAuctions: 4 });
    expect(homeSidoTallyOf([...facts].reverse(), [1n])).toEqual({ sidoId: 26n, auctionCount: 2, countedAuctions: 4 });
  });

  test("고르지 않은 업체의 공고와 공고지역을 번역하지 못한 공고는 세지 않는다", () => {
    const facts = [fact(11n, 48n), fact(12n, 26n, 2n), fact(13n, 26n, 2n), fact(14n, null)];

    expect(homeSidoTallyOf(facts, [1n])).toEqual({ sidoId: 48n, auctionCount: 1, countedAuctions: 1 });
    expect(homeSidoTallyOf([fact(14n, null)], [1n])).toBeNull();
    expect(homeSidoTallyOf([], [1n])).toBeNull();
  });
});
