import { describe, expect, test } from 'bun:test';

import type { OperatorListedFirm } from '@/api/operator';
import { callFirm } from '@/app/(admin)/admin/firms/__fixtures__/calls';
import { CHUNCHEON, DAEJEON, firm } from '@/app/(admin)/admin/firms/__fixtures__/firms';
import {
  BIZNO_FIRM_BASE,
  KAKAO_MAP_SEARCH_BASE,
  NAVER_MAP_SEARCH_BASE
} from '@/shared/lib/external-urls';

import { phoneLinksOf } from './phone-links';

const listed = (over: Partial<OperatorListedFirm>) => callFirm('1', { listed: firm('1', over) });

interface About {
  readonly label?: string | null;
  readonly businessNumber?: string | null;
  readonly region?: string | null;
}

function links(
  onList: ReturnType<typeof callFirm>,
  { label = '예시축산', businessNumber = '9000010023', region = '경남/예시시' }: About = {}
) {
  const about = { firm: { supplierPartyId: '1', supplierLabel: label, businessNumber }, region };
  return phoneLinksOf(about, onList, [DAEJEON, CHUNCHEON]);
}

const naver = (words: string) => `${NAVER_MAP_SEARCH_BASE}${encodeURIComponent(words)}`;

describe('번호를 찾을 곳의 주소', () => {
  test('비즈노는 사업자번호로, 두 지도는 지금 가장 많이 넣는 지역과 상호로 연다', () => {
    expect(links(listed({ mainAreaCodeValueId: CHUNCHEON.codeValueId }))).toEqual({
      bizno: `${BIZNO_FIRM_BASE}9000010023`,
      'naver-map': naver('강원 춘천시 예시축산'),
      'kakao-map': `${KAKAO_MAP_SEARCH_BASE}${encodeURIComponent('강원 춘천시 예시축산')}`
    });
  });

  test('주 지역이 시도 전체면 시도 이름으로 찾는다', () => {
    const shown = links(listed({ mainAreaCodeValueId: DAEJEON.codeValueId }));
    expect(shown['naver-map']).toBe(naver('대전 예시축산'));
  });

  test('세는 기간에 넣은 공고가 없으면 마지막으로 넣은 지역을 쓰고, 그것도 모르면 상호만으로 찾는다', () => {
    const unknownArea = callFirm('1', { listed: null });
    expect(links(unknownArea)['naver-map']).toBe(naver('경남 예시시 예시축산'));
    expect(links(unknownArea, { region: null })['naver-map']).toBe(naver('예시축산'));
  });

  test('지도에서는 회사 꼴을 뺀 상호로 찾는다', () => {
    const inDaejeon = listed({ mainAreaCodeValueId: DAEJEON.codeValueId });
    for (const label of [
      '농업회사법인 주식회사 예시축산',
      '주식회사예시축산',
      '(주)예시축산',
      '예시축산㈜',
      '예시축산 유한회사',
      '예시축산영농조합법인'
    ])
      expect(links(inDaejeon, { label })['naver-map']).toBe(naver('대전 예시축산'));
    expect(links(inDaejeon, { label: '주식회사' })['naver-map']).toBe(naver('대전 주식회사'));
  });

  test('상호를 모르면 지도를, 사업자번호를 모르면 비즈노를 열지 않는다', () => {
    const inDaejeon = listed({ mainAreaCodeValueId: DAEJEON.codeValueId });
    expect(Object.keys(links(inDaejeon, { label: null }))).toEqual(['bizno']);
    expect(Object.keys(links(inDaejeon, { businessNumber: null }))).toEqual([
      'naver-map',
      'kakao-map'
    ]);
  });
});
