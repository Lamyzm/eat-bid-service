/**
 * @module 책임: 지역 상세에서 고른 사업장(주소 `biz`)을 읽고 바꾼다. 내 성적 판의 고르기와 그림의 내 점이 같은 값을 본다. 계정 몫 자료는 이미
 * 다 받아 두어 서버를 다시 읽지 않는다(shallow).
 */
'use client';

import { useQueryState } from 'nuqs';

import { areaSearchParsers } from '../_utils/area-search';

export function useAreaBusiness(businessIds: readonly string[]) {
  const [biz, setBiz] = useQueryState(
    'biz',
    areaSearchParsers.biz.withOptions({ shallow: true, history: 'replace' })
  );
  // 주소에 남은 사업장이 이 계정 사업장이 아니면 전체로 본다.
  const businessId = biz !== null && businessIds.includes(biz) ? biz : null;
  return { businessId, setBusinessId: (next: string | null) => void setBiz(next) };
}
