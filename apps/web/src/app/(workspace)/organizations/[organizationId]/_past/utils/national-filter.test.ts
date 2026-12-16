import { describe, expect, test } from 'bun:test';

import type { NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';

import {
  filterChipText,
  itemQueryOf,
  itemRows,
  parseRegion,
  regionAreaIds,
  regionGroups,
  regionLabel,
  regionToken,
  sampleSentence
} from './national-filter';

const ref = (codeValueId: string, label: string) => ({
  codeValueId,
  code: `c${codeValueId}`,
  scheme: 'eat:eligibility-area',
  label
});
const row = (codeValueId: string, label: string) => ({
  area: ref(codeValueId, label),
  auctionCount: 10,
  aboveFloorPp: null,
  participants: null
});

// 거름이 읽는 칸(시도·시도 전체·시군구 id와 라벨)만 채운 전국 목록이다.
const AREAS = {
  sidos: [
    {
      sido: ref('4900', '경남/전체'),
      whole: row('4900', '경남/전체'),
      areas: [row('4903', '경남/양산시'), row('4901', '경남/김해시')]
    },
    { sido: ref('1000', '서울/전체'), whole: null, areas: [row('1001', '서울/강남구')] }
  ]
} as unknown as NationalAreasV1Response;


describe('전국 낙찰 거름을 계약 query로 옮김', () => {
  test('품목 제한 없음만 고르면 only, 원자와 함께면 include, 안 고르면 거르지 않는다', () => {
    expect(itemQueryOf(['unrestricted'])).toEqual({ items: [], itemUnrestricted: 'only' });
    expect(itemQueryOf(['unrestricted', '가금류', '육류'])).toEqual({
      items: ['육류', '가금류'],
      itemUnrestricted: 'include'
    });
    expect(itemQueryOf([])).toEqual({ items: [], itemUnrestricted: null });
  });

  test('시도는 시도 전체 코드와 시군구 코드로 펼치고, 목록이 없으면 읽기를 미룬다', () => {
    expect(regionAreaIds({ kind: 'all' }, null)).toEqual([]);
    expect(regionAreaIds({ kind: 'area', id: '4901' }, null)).toEqual(['4901']);
    expect(regionAreaIds({ kind: 'sido', id: '4900' }, null)).toBeNull();
    expect(regionAreaIds({ kind: 'sido', id: '4900' }, AREAS)).toEqual(['4900', '4903', '4901']);
    expect(regionAreaIds({ kind: 'sido', id: '1000' }, AREAS)).toEqual(['1001']);
    // 목록에 없는 시도(낡은 주소)는 전국이다.
    expect(regionAreaIds({ kind: 'sido', id: '7777' }, AREAS)).toEqual([]);
  });

  test('주소의 지역 값을 읽고 되쓰며, 꼴이 틀리면 전국이다', () => {
    expect(parseRegion('s4900')).toEqual({ kind: 'sido', id: '4900' });
    expect(parseRegion('a4901')).toEqual({ kind: 'area', id: '4901' });
    expect(parseRegion('x1')).toEqual({ kind: 'all' });
    expect(parseRegion('s012')).toEqual({ kind: 'all' });
    expect(regionToken(parseRegion('a4901'))).toBe('a4901');
    expect(regionToken({ kind: 'all' })).toBeNull();
  });
});

describe('전국 낙찰 거름 판의 글', () => {
  test('지역 목록은 시도 이름 순이고 시도마다 전체 다음 시군구 이름 순이다', () => {
    const groups = regionGroups(AREAS);
    expect(groups.map((group) => group.name)).toEqual(['경남', '서울']);
    expect(groups[0]?.options.map((option) => option.label)).toEqual([
      '경남 전체',
      '김해시',
      '양산시'
    ]);
    expect(regionLabel({ kind: 'sido', id: '4900' }, AREAS)).toBe('경남');
    expect(regionLabel({ kind: 'area', id: '4901' }, AREAS)).toBe('김해시');
    expect(regionLabel({ kind: 'area', id: '4901' }, null)).toBe('참가제한지역');
    expect(regionLabel({ kind: 'all' }, AREAS)).toBe('지역 전체');
  });

  test('단추 글은 건 거름만 적는다 — 없으면 전체, 지역만·품목만·둘 다', () => {
    expect(filterChipText({ kind: 'all' }, '지역 전체', [])).toBe('전국 낙찰: 전체');
    expect(filterChipText({ kind: 'sido', id: '4900' }, '경남', [])).toBe('전국 낙찰: 경남');
    expect(filterChipText({ kind: 'all' }, '지역 전체', ['unrestricted'])).toBe(
      '전국 낙찰: 품목 제한 없는 공고'
    );
    expect(filterChipText({ kind: 'all' }, '지역 전체', ['곡류', '육류'])).toBe(
      '전국 낙찰: 육류 외 1개'
    );
    expect(filterChipText({ kind: 'sido', id: '4900' }, '경남', ['곡류', '육류'])).toBe(
      '전국 낙찰: 경남 · 육류 외 1개'
    );
  });

  test('고르게 뽑아 그렸으면 전국 낙찰 점을 몇 건만 그렸는지 말하고, 아니면 건수만 둔다', () => {
    expect(sampleSentence(140_000, 20_000)).toBe(
      '전국 낙찰 점은 140,000건 중 20,000건만 그렸어요'
    );
    expect(sampleSentence(320, 320)).toBe('낙찰 320건');
  });

  test('품목 칸은 서버 건수를 싣고, 다른 칸을 골랐으면 0건 칸도 막지 않는다', () => {
    const facets = [
      { item: { kind: 'atom' as const, atom: '육류' as const }, count: 40 },
      { item: { kind: 'unrestricted' as const }, count: 12 }
    ];
    const none = itemRows(facets, []);
    expect(none.map((item) => item.label).at(-1)).toBe('품목 제한 없는 공고');
    expect(none.find((item) => item.value === '육류')?.count).toBe(40);
    expect(none.find((item) => item.value === '곡류')).toEqual({
      value: '곡류',
      label: '곡류',
      count: 0,
      checked: false
    });
    expect(itemRows(facets, ['육류']).find((item) => item.value === '곡류')?.resultCount).toBe(1);
  });
});
