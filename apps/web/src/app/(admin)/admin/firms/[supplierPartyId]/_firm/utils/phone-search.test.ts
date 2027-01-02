import { describe, expect, test } from 'bun:test';

import type { OperatorListedFirm } from '@/api/operator';
import { KAKAO_MAP_SEARCH_BASE, NAVER_MAP_SEARCH_BASE } from '@/shared/lib/external-urls';

import { callFirm } from '@/app/(admin)/admin/firms/__fixtures__/calls';
import { CHUNCHEON, DAEJEON, firm } from '@/app/(admin)/admin/firms/__fixtures__/firms';
import { phoneSearchOf } from './phone-search';

const listed = (over: Partial<OperatorListedFirm>) => callFirm('1', { listed: firm('1', over) });

function search(
  sheetFirm: ReturnType<typeof callFirm>,
  {
    label = '예시축산',
    region = '경남/예시시' as string | null
  }: { label?: string | null; region?: string | null } = {}
) {
  return phoneSearchOf(
    {
      firm: { supplierPartyId: '1', supplierLabel: label, businessNumber: '9000010023' },
      region
    },
    { firm: sheetFirm, areas: [DAEJEON, CHUNCHEON] }
  );
}

const found = (base: string, words: string) => `${base}${encodeURIComponent(words)}`;

describe('번호를 찾을 때 견줄 업체 정보', () => {
  test('지금 가장 많이 넣는 지역과 상호를 이어 두 지도에서 찾는다', () => {
    const shown = search(
      listed({
        mainAreaCodeValueId: CHUNCHEON.codeValueId,
        items: { kind: 'known', items: ['김치류', '곡류'] }
      })
    );
    expect(shown).toEqual({
      name: '예시축산',
      businessNumber: '9000010023',
      place: '강원 춘천시 김치류·곡류',
      maps: [
        { name: '네이버 지도', href: found(NAVER_MAP_SEARCH_BASE, '강원 춘천시 예시축산') },
        { name: '카카오맵', href: found(KAKAO_MAP_SEARCH_BASE, '강원 춘천시 예시축산') }
      ]
    });
  });

  test('주 지역이 시도 전체면 시도 이름으로 찾는다', () => {
    const shown = search(listed({ mainAreaCodeValueId: DAEJEON.codeValueId }));
    expect(shown.maps[0]?.href).toBe(found(NAVER_MAP_SEARCH_BASE, '대전 예시축산'));
  });

  test('세는 기간에 넣은 공고가 없으면 마지막으로 넣은 지역을 쓴다', () => {
    const shown = search(callFirm('1', { listed: null }));
    expect(shown.place).toBe('경남 예시시');
    expect(shown.maps[0]?.href).toBe(found(NAVER_MAP_SEARCH_BASE, '경남 예시시 예시축산'));
  });

  test('지도에서는 회사 꼴을 뺀 상호로 찾고, 견줄 상호는 적힌 대로 둔다', () => {
    const inDaejeon = listed({ mainAreaCodeValueId: DAEJEON.codeValueId });
    const searched = (label: string) => search(inDaejeon, { label }).maps[0]?.href;
    const plain = found(NAVER_MAP_SEARCH_BASE, '대전 예시축산');
    for (const label of [
      '농업회사법인 주식회사 예시축산',
      '주식회사예시축산',
      '(주)예시축산',
      '예시축산㈜',
      '예시축산 유한회사',
      '예시축산영농조합법인'
    ])
      expect(searched(label)).toBe(plain);
    expect(search(inDaejeon, { label: '(주)예시축산' }).name).toBe('(주)예시축산');
    expect(searched('주식회사')).toBe(found(NAVER_MAP_SEARCH_BASE, '대전 주식회사'));
  });

  test('지역을 모르면 상호만으로 찾고, 상호를 모르면 지도 링크를 두지 않는다', () => {
    const unknownArea = callFirm('1', { listed: null });
    const byName = search(unknownArea, { region: null });
    expect(byName.place).toBeNull();
    expect(byName.maps[0]?.href).toBe(found(NAVER_MAP_SEARCH_BASE, '예시축산'));
    expect(search(unknownArea, { label: null }).maps).toEqual([]);
  });
});
