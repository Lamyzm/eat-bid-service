/**
 * 시험의 가짜 reader가 업체 하나씩 답하는 함수만 적어도 업체 묶음 읽기(#1046)를 갖추게 한다. 묶음 읽기는 업체마다 하나씩 물은 것과 같아야
 * 하므로(port 계약), 가짜는 그 정의대로 업체마다 하나씩 불러 묶는다.
 */
import type { LearnedPickFirmsReader, LearnedPickReader, LearnedPickValues } from "../src/modules/procurement/application/learned-pick-reader";
import type { MarketRoundReader } from "../src/modules/procurement/application/market-round-reader";
import type { MarketRound } from "../src/modules/procurement/domain/market-position-pick";

export function marketRoundsOf(reader: Pick<MarketRoundReader, "findRounds">): MarketRoundReader {
  return {
    findRounds: (snapshot, query) => reader.findRounds(snapshot, query),
    findRoundsByFirm: async (snapshot, query) => {
      const byFirm = new Map<bigint, readonly MarketRound[]>();
      for (const supplierPartyId of query.supplierPartyIds) {
        byFirm.set(supplierPartyId, await reader.findRounds(snapshot, { ...query, supplierPartyIds: [supplierPartyId] }));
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
