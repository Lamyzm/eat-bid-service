/**
 * @module 책임: 지역 분포에 얹을 고른 사업장의 이 공고 값 하나를 고른다. 넣었으면 넣은 값, 넣지 않았으면 추천이다. 명단이 나온 뒤에도 같은 자리에 선다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { ownValuesIn } from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import { rateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { stageOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/stage';

export interface OwnMark {
  readonly kind: 'mine' | 'eatbid';
  readonly business: string;
  /** 값이 무엇인지 말한다(`넣은 값`, `eatbid 추천`). */
  readonly name: string;
  readonly rate: Rate;
}

export function ownMarkOf(
  outcome: MyAuctionOutcomeV1Response,
  businesses: readonly OwnBusiness[],
  standingId: string
): OwnMark | null {
  const own = ownValuesIn(outcome, businesses).find(({ businessId }) => businessId === standingId);
  if (own === undefined) return null;
  const { bid, eatbid, name: business } = own;
  if (bid !== null) {
    // 명단이 나온 공고의 넣은 값은 결과 칸과 명단이 반올림해 적는다. 여기서만 버리면 같은 값의 끝자리가 칸마다 다르다.
    const rate = stageOf(outcome) === 'opened' ? rateOf(bid.rate.text) : bid.rate;
    return { kind: 'mine', business, name: '넣은 값', rate };
  }
  return eatbid.kind === 'value'
    ? { kind: 'eatbid', business, name: RECOMMENDED_NAME, rate: eatbid.value.rate }
    : null;
}
