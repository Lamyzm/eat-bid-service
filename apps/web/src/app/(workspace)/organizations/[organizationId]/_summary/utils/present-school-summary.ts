/**
 * @module 책임: 학교 화면 맨 위 칸 넷(지난 12달 공고 수, 평균 참여 업체 수와 그 합, 고른 사업장의 내 값 낙찰·하한미달과 분모)과
 * 사업장 고르개를 공고 묶음 하나에서 센다.
 *
 * 공고 수와 평균 참여는 학교의 사실이라 사업장과 무관하고, 확장 학교 줄과 같은 장부(#307)에서 센다. 내 값 칸은 결과 화면과 같은 상태
 * 규칙(`ownStateOf`)으로 세어 같은 공고가 두 화면에서 다른 상태가 되지 않게 한다.
 */
import { ownStateOf } from '@/entities/auction-ledger/utils/ledger-result';
import { buildSchoolRoute, type SchoolRoute } from '@/routing/school';

import type {
  SchoolAuction,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';

export interface BusinessChoice extends SchoolBusiness {
  readonly href: SchoolRoute;
  readonly current: boolean;
}

export interface SchoolSummaryView {
  readonly noticeCount: number;
  readonly windowText: string;
  /** 공고가 없으면 null이다. 평균은 반올림한 정수 곳 수다. */
  readonly participation: { readonly average: number; readonly total: number } | null;
  readonly own: {
    readonly name: string;
    readonly submitted: number;
    readonly won: number;
    readonly below: number;
  };
}

/** 정수 평균을 반올림(0.5는 올림)한다. */
function roundedAverage(total: number, count: number): number {
  return Math.floor((2 * total + count) / (2 * count));
}

export function presentSchoolSummary(
  auctions: readonly SchoolAuction[],
  selected: SchoolBusiness,
  windowText: string
): SchoolSummaryView {
  const total = auctions.reduce((sum, auction) => sum + auction.row.bidderCount, 0);
  const states = auctions.flatMap((auction) => {
    const row = auction.byBusiness.get(selected.businessId);
    const state = row === undefined ? null : ownStateOf(row);
    return state === null ? [] : [state];
  });
  return {
    noticeCount: auctions.length,
    windowText,
    participation:
      auctions.length === 0 ? null : { average: roundedAverage(total, auctions.length), total },
    own: {
      name: selected.name,
      submitted: states.length,
      won: states.filter((state) => state === 'won').length,
      below: states.filter((state) => state === 'below').length
    }
  };
}

/** 사업장 고르개다. 첫 사업장은 주소에서 뺀다. */
export function businessChoices(
  organizationId: string,
  businesses: readonly SchoolBusiness[],
  selected: SchoolBusiness
): readonly BusinessChoice[] {
  return businesses.map((business, index) => ({
    ...business,
    href: buildSchoolRoute({ organizationId, firm: index === 0 ? null : business.businessId }),
    current: business.businessId === selected.businessId
  }));
}
