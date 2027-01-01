/**
 * @module 책임: 기준 사업장이 이 학교에 넣은 공고에서 실제 낙찰 수와, `eatbid 추천`을 대신 넣었다면 낙찰했을 수를 센다. 다시 매긴 등수는 서버가 준 것이고, 여기서는 건수만
 * 센다. 세는 단위는 공고다.
 */
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface ReplayCount {
  /** `eatbid 추천`의 값으로 낙찰했을 공고 수다. */
  readonly picked: number;
  readonly mine: number;
}

/** @param rounds 사업장이 넣었고 eatbid 값도 있는 공고다(`replayedRounds`). */
export function countReplay(
  rounds: readonly Round[],
  values: EatbidValues,
  { supplierPartyId }: OwnBusiness
): ReplayCount {
  return {
    picked: rounds.filter(({ auctionId }) => values.of(auctionId).picked?.won === true).length,
    mine: rounds.filter(({ win }) => supplierPartyId !== null && win?.party === supplierPartyId)
      .length
  };
}
