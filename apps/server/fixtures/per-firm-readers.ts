/**
 * 시험의 가짜 reader가 업체 하나씩 답하는 함수만 적어도 업체 묶음 읽기(#1046)를 갖추게 한다. 묶음 읽기는 업체마다 하나씩 물은 것과 같아야
 * 하므로(port 계약), 가짜는 그 정의대로 업체마다 하나씩 불러 묶는다.
 */
import type { LearnedPickFirmsReader, LearnedPickReader, LearnedPickValues } from "../src/modules/procurement/application/learned-pick-reader";
import type { FirmMarketRound, MarketRoundReader } from "../src/modules/procurement/application/market-round-reader";
import type { MarketRound } from "../src/modules/procurement/domain/market-position-pick";

/** 가짜 시장 회차에 V6 특징을 빈 묶음으로 단다. 특징을 보는 시험은 자기 회차를 따로 만든다. */
export function firmRoundOf(round: MarketRound, index: number): FirmMarketRound {
  return {
    ...round,
    auctionAttemptId: BigInt(index + 1),
    openedMonthKst: "2026-11",
    traits: { baseAmount: null, participation: { organization: "", eligibilityArea: "", location: "" } },
  };
}

export function marketRoundsOf(reader: Pick<MarketRoundReader, "findRounds">): MarketRoundReader {
  return {
    findRounds: (snapshot, query) => reader.findRounds(snapshot, query),
    findRoundsByFirm: async (snapshot, query) => {
      const byFirm = new Map<bigint, readonly FirmMarketRound[]>();
      for (const supplierPartyId of query.supplierPartyIds) {
        const rounds = await reader.findRounds(snapshot, { ...query, supplierPartyIds: [supplierPartyId] });
        byFirm.set(supplierPartyId, rounds.map((round, index) => firmRoundOf(round, index)));
      }
      return byFirm;
    },
  };
}

export function learnedReaderOf(reader: Pick<LearnedPickReader, "read">): LearnedPickFirmsReader {
  return {
    read: (input) => reader.read(input),
    readFirms: async (input) => {
      const byFirm = new Map<bigint, LearnedPickValues | null>();
      for (const supplierPartyId of input.supplierPartyIds) {
        byFirm.set(supplierPartyId, await reader.read({ supplierPartyId, auctionAttemptIds: input.auctionAttemptIds }).catch(() => null));
      }
      return byFirm;
    },
  };
}
