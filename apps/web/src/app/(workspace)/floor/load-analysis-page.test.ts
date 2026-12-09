import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { MyBusinessesRead } from '@/api/account/server';
import { presentRateChart } from '@/entities/rate-chart/utils/present-rate-chart';

import { areaAnalysisResponse } from './__fixtures__/area-analysis';
import { loadAnalysisPage, type AnalysisBoard } from './load-analysis-page';

const businesses = (ids: readonly string[]): MyBusinessesRead =>
  ({
    kind: 'businesses',
    response: {
      businesses: ids.map((businessId, index) => ({
        businessId,
        supplier: { kind: 'linked' },
        supplierLabel: index === 0 ? '(주)오뚜기축산' : '신성유통'
      }))
    }
  }) as unknown as MyBusinessesRead;

function load(
  search: { months?: 3 | 6 | 12; business?: string; area?: string },
  asked: unknown[] = []
) {
  return loadAnalysisPage({
    search: {
      months: search.months ?? null,
      business: search.business ?? null,
      area: search.area ?? null
    },
    today: '2026-12-07',
    readBusinesses: async () => businesses(['11', '12']),
    readAnalysis: async (input) => {
      asked.push(input);
      if (input.eligibilityAreaId === '999') return { kind: 'not-found' };
      // 창의 달을 처음부터 끝까지 한 달씩 깐다.
      const months: string[] = [];
      const last = Temporal.PlainYearMonth.from(input.throughMonth);
      for (
        let month = Temporal.PlainYearMonth.from(input.fromMonth);
        Temporal.PlainYearMonth.compare(month, last) <= 0;
        month = month.add({ months: 1 })
      )
        months.push(month.toString());
      return {
        kind: 'analysis',
        response: areaAnalysisResponse({ months, businessId: input.businessId })
      };
    }
  });
}

describe('심화 분석 화면 조립', () => {
  test('기본은 진행 중인 달을 뺀 앞 6달·첫 사업장·서버가 고른 지역이고 하한율 90% 공고를 묻는다', async () => {
    const asked: unknown[] = [];
    const view = (await load({}, asked)) as AnalysisBoard;
    expect(view.kind).toBe('ready');
    expect(asked).toEqual([
      {
        businessId: '11',
        fromMonth: '2026-06',
        throughMonth: '2026-11',
        floorRate: '90.000',
        eligibilityAreaId: null
      }
    ]);
    expect(view.rangeText).toBe('2026년 6월~11월');
    expect(view.areaName).toBe('경남 김해시');
    // 이 사업장이 넣어 온 지역만, 넣은 공고 많은 순이다. 넣지 않은 지역(거창군 등)은 없다.
    expect(view.pickers.areas.map((option) => [option.label, option.selected])).toEqual([
      ['경남 김해시', true],
      ['경남 전체', false],
      ['경남 창원시', false]
    ]);
    expect(view.pickers.periods.find((option) => option.selected)?.href).toBe('/floor');
  });

  test('머리 숫자는 그래프 아래 달 칸을 더한 값과 같고 유찰을 따로 센다', async () => {
    const view = (await load({})) as AnalysisBoard;
    const chart = presentRateChart(view.chart);
    const [winning, mine, floor, below] = view.head.cells;
    // 달마다 공고 다섯·넣은 공고 넷·하한미달 하나·유찰 하나다.
    expect(chart.totals).toEqual({ noticeCount: 30, submitted: 24, belowFloor: 6 });
    expect(winning?.details).toEqual(['낙찰 24건', '유찰 6건 제외']);
    expect(mine?.details).toEqual(['넣은 공고 24건']);
    expect(floor?.details[0]).toBe('공고 30건');
    expect(floor?.details[1]).toMatch(/^평균 \d+\.\d{3}%$/);
    expect(below).toMatchObject({ value: '6건', details: ['넣은 공고 24건 중'], mark: 'below' });
  });

  test('지역·기간·사업장 고르개는 주소에 바뀐 것만 남긴다', async () => {
    const view = (await load({ months: 12, business: '12', area: '461' })) as AnalysisBoard;
    expect(view.pickers.periods.map((option) => option.href)).toEqual([
      '/floor?months=3&business=12',
      '/floor?business=12',
      '/floor?months=12&business=12'
    ]);
    // 사업장마다 넣어 온 지역이 다르므로 사업장을 바꾸면 지역을 비운다.
    expect(view.pickers.businesses.map((option) => option.href)).toEqual([
      '/floor?months=12',
      '/floor?months=12&business=12'
    ]);
    expect(view.pickers.areas.map((option) => option.href)).toEqual([
      '/floor?months=12&business=12&area=460',
      '/floor?months=12&business=12&area=189',
      '/floor?months=12&business=12&area=461'
    ]);
  });

  test('창 안에 넣은 공고가 없는 사업장은 지역 칩 없이 넣은 공고 없음 상태가 된다', async () => {
    const view = await loadAnalysisPage({
      search: { months: null, business: null, area: null },
      today: '2026-12-07',
      readBusinesses: async () => businesses(['11']),
      readAnalysis: async (input) => ({
        kind: 'analysis',
        response: {
          ...areaAnalysisResponse({ months: [input.fromMonth], businessId: input.businessId }),
          area: null,
          rows: [],
          firms: [],
          submittedAreas: [],
          counts: { rows: 0, awarded: 0, failed: 0, undetermined: 0 }
        }
      })
    });
    expect(view.kind).toBe('no-area');
    if (view.kind !== 'no-area') return;
    expect(view.pickers.areas).toEqual([]);
    expect(view.pickers.periods).toHaveLength(3);
  });

  test('주소에 남은 지역이 참가제한지역이 아니면 기본 지역으로 다시 읽는다', async () => {
    const asked: { eligibilityAreaId: string | null }[] = [];
    const view = await load({ area: '999' }, asked);
    expect(view.kind).toBe('ready');
    expect(asked.map((input) => input.eligibilityAreaId)).toEqual(['999', null]);
  });

  test('업체 표는 내 사업장을 맨 위에 두고 비율은 하한 위·하한미달 분모와 하한 위 중 낙찰로 센다', async () => {
    const view = (await load({})) as AnalysisBoard;
    expect(view.firms[0]).toMatchObject({ name: '(주)오뚜기축산', mine: true });
    const other = view.firms[1]!;
    expect(other.name).toBe('(주)남해유통');
    expect(other.above).toEqual({ total: 38, part: 23, percentText: '60.5%' });
    expect(other.won).toEqual({ total: 23, part: 3, percentText: '13.0%' });
  });

  test('사업장 목록이나 분석이 403이면 다시 시도가 아니라 권한 없음이다', async () => {
    const search = { months: null, business: null, area: null };
    expect(
      await loadAnalysisPage({
        search,
        today: '2026-12-07',
        readBusinesses: async () => ({ kind: 'forbidden' }),
        readAnalysis: async () => ({ kind: 'forbidden' })
      })
    ).toEqual({ kind: 'forbidden' });
    expect(
      await loadAnalysisPage({
        search,
        today: '2026-12-07',
        readBusinesses: async () => businesses(['11']),
        readAnalysis: async () => ({ kind: 'forbidden' })
      })
    ).toEqual({ kind: 'forbidden' });
  });
});
