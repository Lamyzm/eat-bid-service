import { describe, expect, test } from 'bun:test';

import type {
  NationalAreasV1Response,
  NationalAwardPointsV1Response
} from '@eatbid/contracts/api/v1/analysis';

import {
  filterChipText,
  itemQueryOf,
  itemRows,
  parseRegion,
  regionAreaIds,
  regionGroups,
  regionLabel,
  regionToken,
  sampleText,
  trendLines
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

const pp = (value: string) => ({ value, unit: 'percentage-points' as const });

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
    expect(regionLabel({ kind: 'area', id: '4901' }, null)).toBe('지역');
  });

  test('단추 글은 묶음 이름·지역·품목(첫 품목 외 N)이다', () => {
    expect(filterChipText('전국', [])).toBe('전국 낙찰 · 전국 · 모든 품목');
    expect(filterChipText('경남', ['unrestricted'])).toBe('전국 낙찰 · 경남 · 품목 제한 없음');
    expect(filterChipText('경남', ['unrestricted', '육류', '곡류'])).toBe(
      '전국 낙찰 · 경남 · 육류 외 2'
    );
  });

  test('고르게 뽑아 그렸으면 몇 건 중 몇 건을 그렸는지 말한다', () => {
    expect(sampleText(140_000, 20_000)).toBe('140,000건 중 20,000건 표시');
    expect(sampleText(320, 320)).toBe('320건');
  });

  test('품목 칸은 서버 건수를 싣고, 다른 칸을 골랐으면 0건 칸도 막지 않는다', () => {
    const facets = [
      { item: { kind: 'atom' as const, atom: '육류' as const }, count: 40 },
      { item: { kind: 'unrestricted' as const }, count: 12 }
    ];
    const none = itemRows(facets, []);
    expect(none.map((item) => item.label).at(-1)).toBe('품목 제한 없음');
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

describe('품목별 달 가운데 선', () => {
  const response = {
    facets: {
      items: [
        { item: { kind: 'atom' as const, atom: '육류' as const }, count: 40 },
        { item: { kind: 'unrestricted' as const }, count: 12 }
      ]
    },
    monthly: [
      {
        item: { kind: 'atom' as const, atom: '육류' as const },
        month: '2026-03',
        medianAboveFloorPp: pp('0.0500'),
        count: 9
      },
      {
        item: { kind: 'atom' as const, atom: '육류' as const },
        month: '2026-02',
        medianAboveFloorPp: pp('0.0400'),
        count: 2
      },
      {
        item: { kind: 'unrestricted' as const },
        month: '2026-02',
        medianAboveFloorPp: pp('0.1000'),
        count: 6
      }
    ]
  } satisfies Pick<NationalAwardPointsV1Response, 'facets' | 'monthly'>;

  test('고른 품목을 판 순서로 달 순 선으로 내고, 품목을 안 고르면 선이 없다', () => {
    const { lines, omitted } = trendLines(response, ['unrestricted', '육류']);
    expect(lines.map((line) => line.label)).toEqual(['육류', '품목 제한 없음']);
    expect(lines[0]?.months.map((month) => month.month)).toEqual(['2026-02', '2026-03']);
    expect(lines[0]?.count).toBe(40);
    expect(omitted).toBe(0);
    expect(trendLines(response, []).lines).toEqual([]);
    expect(trendLines({ ...response, monthly: null }, ['육류']).lines).toEqual([]);
  });

  test('넷 이상 고르면 앞 셋만 선으로 내고 남은 수를 센다', () => {
    const { lines, omitted } = trendLines(response, [
      '육류',
      '가금류',
      '농산물',
      '수산물',
      'unrestricted'
    ]);
    expect(lines.map((line) => line.label)).toEqual(['육류', '가금류', '농산물']);
    expect(omitted).toBe(2);
  });
});
