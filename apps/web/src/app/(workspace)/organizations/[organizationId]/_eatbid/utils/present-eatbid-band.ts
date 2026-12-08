/**
 * @module 책임: 이 학교 지난 12달에서 사업장마다 eatbid 값과 내 값의 낙찰 수를 분모와 함께 센다. 결과 화면 사업장 칸과 같은 상태
 * 규칙(`eatbidStateOf`·`ownStateOf`)으로 세어 같은 공고가 두 화면에서 다르게 세지지 않게 한다.
 *
 * 결론 표지(나아요·차이 없음)는 두지 않는다. 학교 하나의 공고 몇 건은 그 판단의 근거가 못 되고, 성적 화면은 다른 분모(석 달 넣은
 * 공고)로 같은 표지를 쓰므로 여기서 쓰면 같은 말이 다른 뜻이 된다(#281 학교 시안 2판).
 */
import { eatbidStateOf, ownStateOf } from '@/entities/auction-ledger/utils/ledger-result';

import type {
  SchoolAuction,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';

export interface EatbidBandLine {
  readonly name: string;
  /** 넣은 공고 수와 그중 내 값 낙찰 수다. */
  readonly submitted: number;
  readonly ownWon: number;
  /** eatbid 값이 있던 공고 수(넣은 공고 중)와 그중 eatbid 값이 낙찰이었을 수다. */
  readonly valued: number;
  readonly eatbidWon: number;
}

export function presentEatbidBand(
  auctions: readonly SchoolAuction[],
  businesses: readonly SchoolBusiness[]
): readonly EatbidBandLine[] {
  return businesses.map((business) => {
    const rows = auctions.flatMap((auction) => {
      const row = auction.byBusiness.get(business.businessId);
      return row === undefined || row.own === null ? [] : [row];
    });
    const valued = rows.filter((row) => row.eatbid.state === 'value');
    return {
      name: business.name,
      submitted: rows.length,
      ownWon: rows.filter((row) => ownStateOf(row) === 'won').length,
      valued: valued.length,
      eatbidWon: valued.filter((row) => eatbidStateOf(row) === 'won').length
    };
  });
}
