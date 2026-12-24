import { describe, expect, test } from 'bun:test';
import type { FirmSearchV1Response } from '@eatbid/contracts/api/v1/firms';

import {
  conditionsLabel,
  facetCount,
  filterRows,
  NO_CONDITIONS,
  toggle
} from './filter-firm-results';
import { presentFirmResults } from './present-firm-results';

type Ready = Extract<FirmSearchV1Response, { state: 'ready' }>;

const area = (label: string | null) => ({
  codeValueId: '7651',
  code: '15653',
  scheme: 'eat:eligibility-area',
  label
});

const row = (id: number, name: string, sameName: boolean) => ({
  supplierPartyId: String(id),
  name,
  sameName,
  lastBidAt: id === 3 ? '2025-03-08T01:00:00Z' : '2026-12-11T01:00:00Z',
  recent: {
    auctionCount: 1972,
    wonCount: 168,
    topOrganization:
      id === 3 ? null : { organizationId: '41', name: '가람초등학교', type: 'school' }
  },
  mainArea: id === 1 ? area('경남/양산시') : id === 2 ? area('부산') : null
});

const ready: Ready = {
  state: 'ready',
  rows: [row(1, '가람푸드', true), row(2, '가람푸드시스템', false), row(3, '새가람푸드', false)],
  sameNameCount: 1,
  totalCount: 1818,
  nextCursor: '3',
  quota: { day: '2026-12-16', used: 12, limit: 100 },
  meta: {
    asOf: '2026-12-16T09:00:00Z',
    lineage: {
      buildId: '5285',
      sourceReleaseId: null,
      calcVersion: null,
      computedAt: null,
      coverage: null,
      regionScheme: null
    }
  }
};

describe('업체 찾기 결과 표(#1005, #1110)', () => {
  test('줄은 업체 상세로 가고 주로 낸 지역은 `경남 양산시`처럼 쓰며 정하지 못했으면 모름이다', () => {
    const [first, second, third] = presentFirmResults('가람푸드', ready).rows;
    expect(first?.href).toBe('/firms/1');
    expect(first?.areaText).toBe('경남 양산시');
    expect(first?.areaGroup).toBe('경남');
    expect(second?.areaGroup).toBe('부산');
    expect(third?.areaText).toBe('모름');
    expect(first?.auctionText).toBe('1,972건');
    expect(first?.lastBidText).toBe('12-11');
    expect(third?.lastBidText).toBe('2025-03-08');
    expect(third?.school).toBeNull();
  });

  test('지역 칸은 업체가 많은 시도 먼저이고 모름은 맨 뒤이며, 다음 쪽 주소는 검색어와 커서를 싣는다', () => {
    const view = presentFirmResults('가람푸드', ready);
    expect(view.areaGroups).toEqual(['경남', '부산', '모름']);
    expect(view.totalCount).toBe(1818);
    expect(view.nextHref).toBe('/firms?q=%EA%B0%80%EB%9E%8C%ED%91%B8%EB%93%9C&cursor=3');
    expect(presentFirmResults('가람푸드', { ...ready, nextCursor: null }).nextHref).toBeNull();
  });

  test('기준 시각은 이 수가 담은 마지막 결과의 시각이고 계산한 적이 없으면 비운다(#1359)', () => {
    const basisOf = (meta: Partial<Ready['meta']>) =>
      presentFirmResults('가람푸드', { ...ready, meta: { ...ready.meta, ...meta } }).basisText;
    expect(basisOf({})).toBe('넣은 공고·낙찰은 최근 12달');
    expect(
      basisOf({
        lineage: { ...ready.meta.lineage, computedAt: '2026-12-15T12:50:00Z' },
        collected: { resultsThrough: '2026-12-16T05:10:00Z', publicationsAfterBuild: 3 }
      })
    ).toBe('넣은 공고·낙찰은 최근 12달 · 14:10 기준');
  });

  test('처음엔 조건 없음이고, 칸을 끄면 그 칸 업체가 빠지며 칩 글은 켠 칸을 말한다', () => {
    const view = presentFirmResults('가람푸드', ready);
    expect(conditionsLabel(view, NO_CONDITIONS)).toBe('조건 없음');
    const noBusan = toggle(NO_CONDITIONS, 'area', '부산', false);
    expect(filterRows(view.rows, noBusan).map((entry) => entry.name)).toEqual([
      '가람푸드',
      '새가람푸드'
    ]);
    expect(conditionsLabel(view, noBusan)).toBe('경남, 모름');
    // 칸 옆 숫자는 다른 묶음 조건 아래 그 칸에 걸리는 업체 수다.
    const recent = toggle(NO_CONDITIONS, 'last', '30일 넘음', false);
    expect(facetCount(view.rows, recent, 'area', '모름')).toBe(0);
    expect(facetCount(view.rows, recent, 'area', '경남')).toBe(1);
  });
});
