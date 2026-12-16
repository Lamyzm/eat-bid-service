/**
 * @module 책임: 학교 상세에서 고른 사업장을 주소(`firm`)에 두고 읽는다. 열린 공고 값·그림의 넣은 자리·표의 내 값·내 성적이 같은 사업장을
 * 본다. 주소의 id가 계정 사업장이 아니면 첫 사업장으로 읽는다 — 손으로 고친 주소가 빈 칸을 만들지 않게 한다.
 */
'use client';

import { useQueryState } from 'nuqs';

import { schoolSearchParsers } from '../_utils/school-search';
import type { SchoolBusiness } from '../_utils/school-view';

export function usePickedBusiness(businesses: readonly SchoolBusiness[]) {
  const [firm, setFirm] = useQueryState('firm', {
    ...schoolSearchParsers.firm,
    history: 'replace'
  });
  const picked =
    businesses.find((business) => business.businessId === firm) ?? businesses[0] ?? null;
  return {
    picked,
    // 첫 사업장은 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다(`routing/school`과 같은 규칙).
    pick: (businessId: string) =>
      void setFirm(businessId === businesses[0]?.businessId ? null : businessId)
  };
}
