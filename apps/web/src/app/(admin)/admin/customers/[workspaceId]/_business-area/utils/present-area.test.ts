import { describe, expect, test } from 'bun:test';

import {
  areaSummary,
  filterGroups,
  qualifiedAreaName,
  sameAreas,
  sidoIndex,
  sourceTag,
  toggleArea
} from './present-area';

const area = (code: string, label: string | null) => ({
  codeValueId: code,
  code,
  scheme: 'eat:eligibility-area',
  label
});
const gyeongnam = {
  all: area('15000', '경남/전체'),
  parts: [area('15653', '경남/김해시'), area('15330', '경남/양산시')]
};
const busan = { all: area('26000', '부산/전체'), parts: [area('26440', '부산/강서구')] };

describe('넣을 지역 판의 말', () => {
  test('지역 모름만 할 일 색이고 나머지 출처는 사실로 적는다', () => {
    expect(sourceTag('unset')).toEqual({ text: '정하지 않음', tone: 'caution' });
    expect(sourceTag('past-bids').tone).toBe('neutral');
  });

  test('지역이 많으면 앞 셋과 나머지로 나누고, 라벨이 없으면 코드로 부른다', () => {
    const none = sidoIndex([]);
    expect(areaSummary([], none)).toEqual({ head: [], rest: [] });
    expect(areaSummary([area('15653', '경남/김해시'), area('99999', null)], none)).toEqual({
      head: ['경남/김해시', '99999'],
      rest: []
    });
    expect(
      areaSummary(
        [area('1', '가'), area('2', '나'), area('3', '다'), area('4', '라'), area('5', '마')],
        none
      )
    ).toEqual({ head: ['가', '나', '다'], rest: ['라', '마'] });
  });

  test('시군구 이름에는 시도를 붙이되 라벨에 이미 시도가 있으면 두 번 붙이지 않는다', () => {
    const plain = {
      all: area('48000', '경상남도 전체'),
      parts: [area('48120', '창원시'), area('48820', '고성군')]
    };
    const gangwonGoseong = { all: area('42000', '강원도 전체'), parts: [area('42820', '고성군')] };
    const index = sidoIndex([gyeongnam, plain, gangwonGoseong]);
    expect(qualifiedAreaName(area('48820', '고성군'), index)).toBe('경상남도 고성군');
    expect(qualifiedAreaName(area('42820', '고성군'), index)).toBe('강원도 고성군');
    expect(qualifiedAreaName(area('15653', '경남/김해시'), index)).toBe('경남/김해시');
    expect(qualifiedAreaName(area('48000', '경상남도 전체'), index)).toBe('경상남도 전체');
  });

  test('찾기 글이 시도에 맞으면 묶음 통째로, 시군구에 맞으면 그 시군구만 남긴다', () => {
    expect(filterGroups([gyeongnam, busan], '')).toHaveLength(2);
    expect(filterGroups([gyeongnam, busan], '부산')).toEqual([busan]);
    expect(filterGroups([gyeongnam, busan], '김해')).toEqual([
      { ...gyeongnam, parts: [area('15653', '경남/김해시')] }
    ]);
    expect(filterGroups([gyeongnam, busan], '김 해')).toHaveLength(1);
    expect(filterGroups([gyeongnam, busan], '서울')).toEqual([]);
  });
});

describe('넣을 지역 창의 고름', () => {
  const gimhae = area('15653', '경남/김해시');
  const yangsan = area('15330', '경남/양산시');

  test('지역을 켜면 끝에 붙고, 끄면 빠지며, 다시 켠 지역은 끝으로 간다', () => {
    const picked = toggleArea(toggleArea([], gimhae, true), yangsan, true);
    expect(picked.map((item) => item.code)).toEqual(['15653', '15330']);
    expect(toggleArea(picked, gimhae, false).map((item) => item.code)).toEqual(['15330']);
    expect(toggleArea(picked, gimhae, true).map((item) => item.code)).toEqual(['15330', '15653']);
  });

  test('고른 지역이 지금 정한 지역과 순서만 다르면 같은 묶음이고, 하나라도 다르면 다르다', () => {
    expect(sameAreas([yangsan, gimhae], [gimhae, yangsan])).toBe(true);
    expect(sameAreas([gimhae], [gimhae, yangsan])).toBe(false);
    expect(sameAreas([], [])).toBe(true);
  });
});
