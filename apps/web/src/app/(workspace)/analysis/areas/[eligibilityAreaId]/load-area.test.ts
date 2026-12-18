import { describe, expect, test } from 'bun:test';

import type { MyBusinessesRead } from '@/api/account/server';

import {
  GIMHAE_ID,
  myAreaRecordFixture,
  nationalAreasFixture,
  YANGSAN_ID
} from '@/app/(workspace)/analysis/(tabs)/__fixtures__/areas';
import {
  areaAwardPointsFixture,
  areaDistributionWithMonths,
  areaOrganizationsFixture,
  areaSummaryWithConditions,
  areaWinnersFixture,
  EMPTY_AREA_ID,
  NAMHAE_ID
} from './__fixtures__/area-detail';
import type { AreaSearch } from './_utils/area-search';
import { loadArea, type AreaReaders, type AreaReady } from './load-area';

const SEARCH: AreaSearch = { period: '12m', biz: null, floor: null, band: null };

function businesses(count: number): MyBusinessesRead {
  return {
    kind: 'businesses',
    response: {
      businesses: Array.from({ length: count }, (_unused, index) => ({
        businessId: String(20 + index),
        businessNumber: '9000000108',
        registeredAt: '2026-09-01T00:00:00Z',
        supplier: { kind: 'linked' as const, supplierPartyId: String(4200 + index) },
        location: null,
        supplierLabel: `업체${index + 1}`
      }))
    }
  };
}

const ok = <T>(response: T | null) =>
  response === null ? ({ kind: 'not-found' } as const) : ({ kind: 'ok', response } as const);

function readers(count: number, overrides: Partial<AreaReaders> = {}): AreaReaders {
  const ids = Array.from({ length: count }, (_unused, index) => String(20 + index));
  return {
    readSummary: async (input) =>
      ok(
        areaSummaryWithConditions(input.eligibilityAreaId, {
          period: input.period,
          floorRate: input.floorRate ?? null,
          band: input.baseAmountBand ?? null
        })
      ),
    readDistribution: async (input) =>
      ok(areaDistributionWithMonths(input.eligibilityAreaId, input.period)),
    readOrganizations: async (input) =>
      ok(areaOrganizationsFixture(input.eligibilityAreaId, input.period)),
    readWinners: async (input) => ok(areaWinnersFixture(input.eligibilityAreaId, input.period)),
    readAwardPoints: async (input) => {
      const response = areaAwardPointsFixture(input.eligibilityAreaId, input.period);
      return response === null ? { kind: 'not-found' } : { kind: 'points', response };
    },
    readNational: async ({ period }) => nationalAreasFixture(period),
    readBusinesses: async () => businesses(count),
    readRecord: async (input) => {
      const response = myAreaRecordFixture(input.eligibilityAreaId, ids, input.period);
      return response === null ? { kind: 'not-found' } : { kind: 'record', response };
    },
    readBoard: async () => ({
      kind: 'board',
      response: { regionPreference: 'unconfirmed', asOf: '2026-11-24T01:40:00Z', rows: [] }
    }),
    ...overrides
  };
}

async function ready(id: string, search: AreaSearch = SEARCH, count = 3): Promise<AreaReady> {
  const view = await loadArea(id, search, readers(count));
  if (view.kind !== 'ready') throw new Error(`준비 갈래가 아니다: ${view.kind}`);
  return view;
}

describe('지역 상세 조립(loadArea)', () => {
  test('숫자가 아닌 지역 id는 서버에 묻지 않고 없는 지역이다', async () => {
    let asked = false;
    const view = await loadArea(
      '김해시',
      SEARCH,
      readers(1, {
        readSummary: async () => {
          asked = true;
          return { kind: 'not-found' };
        }
      })
    );
    expect(view.kind).toBe('not-found');
    expect(asked).toBe(false);
  });

  test('참가제한지역이 아닌 id(404)는 없는 지역이다', async () => {
    expect((await loadArea('999999', SEARCH, readers(1))).kind).toBe('not-found');
  });

  test('머리는 빵부스러기 심화 분석 › 전국 › 경남 › 김해시 제한과 시도 펼침 링크를 갖는다', async () => {
    const view = await ready(GIMHAE_ID);
    expect(view.heading.crumbs.map((crumb) => crumb.label)).toEqual([
      '심화 분석',
      '전국',
      '경남',
      '김해시 제한'
    ]);
    expect(view.heading.crumbs[2]?.href).toBe('/analysis/national?sido=4900');
    expect(view.heading.crumbs[3]?.href).toBeNull();
    expect(view.heading.title).toBe('경남 김해시 제한 공고');
    expect(view.heading.subtitle).toBe('참가제한지역 · 지난 12달 · 개찰 2025-11-25 ~ 2026-11-24');
  });

  test('답 숫자는 낙찰 값 가운데를 부호 없이 소수 셋과 `%p 위`로 낸다', async () => {
    const view = await ready(GIMHAE_ID);
    expect(view.answer).toEqual({ kind: 'value', number: '0.036', unit: '%p 위' });
    expect(view.answerSample).toBe('공고 1,988건');
  });

  test('요약 칸은 공고·학교, 보통 참여, 하한미달(정수 %), 이 지역만 연 공고, 함께 연 공고, 시도 전체를 연 공고다', async () => {
    const view = await ready(GIMHAE_ID);
    expect(view.stats.map((stat) => stat.term)).toEqual([
      '지난 12달 공고',
      '보통 참여',
      '하한미달',
      '이 지역만 연 공고',
      '함께 연 공고',
      '경남 전체를 연 공고'
    ]);
    // 경남 전체를 연 공고는 전국 응답의 경남 전체 줄이다.
    expect(view.stats[5]?.detail).toEqual({ kind: 'value', text: '1,765건' });
    expect(view.stats[0]?.detail).toEqual({ kind: 'value', text: '1,988건 · 학교 221곳' });
    expect(view.stats[1]?.detail).toEqual({ kind: 'value', text: '68곳' });
    expect(view.stats[2]?.detail).toEqual({ kind: 'value', text: '참여 업체 중 45%' });
  });

  test('표본이 50건 아래인 지역은 숫자 대신 `–`와 까닭, 그림 대신 공고 표다', async () => {
    const view = await ready(NAMHAE_ID);
    expect(view.answer.kind).toBe('empty');
    expect(view.awards.kind).toBe('too-few');
    if (view.awards.kind !== 'too-few') return;
    expect(view.awards.reason).toBe(
      '공고가 35건이라 그림을 보여 드리지 않아요. 50건부터 보여 드려요.'
    );
    expect(view.awards.rows.length).toBe(30);
    expect(view.awards.rows[0]?.gapText).toMatch(/^[+−]?\d\.\d{3}%p$/);
  });

  test('공고가 한 건도 없는 지역은 빈 화면 갈래이고 같은 시도 다른 지역은 남는다', async () => {
    const view = await loadArea(EMPTY_AREA_ID, SEARCH, readers(1));
    expect(view.kind).toBe('empty');
    if (view.kind !== 'empty') return;
    expect(view.heading.title).toBe('경남 의령군 제한 공고');
    expect(view.siblings.kind).toBe('rows');
  });

  test('하한율 조건을 걸면 낙찰 점도 그 하한율 공고만 남는다', async () => {
    const all = await ready(GIMHAE_ID);
    const floor = await ready(GIMHAE_ID, { ...SEARCH, floor: '88.000' });
    if (all.awards.kind !== 'dots' || floor.awards.kind !== 'dots')
      throw new Error('점 그림이 아니다');
    expect(all.awards.awards.length).toBe(320);
    expect(floor.awards.awards.length).toBe(64);
    expect(floor.conditions.label).toBe('지난 12달 · 하한율 88%');
    expect(floor.conditions.changed).toBe(true);
  });

  test('조건 판 줄 숫자는 그 칸을 고르면 남는 건수이고 맨 앞 `전체`는 축을 빼면 남는 건수다', async () => {
    const view = await ready(GIMHAE_ID, { ...SEARCH, floor: '90.000' });
    expect(view.conditions.floorRates).toEqual([
      { value: '', label: '전체', count: 1988, checked: false },
      { value: '90.000', label: '90.000%', count: 1590, checked: true },
      { value: '88.000', label: '88.000%', count: 398, checked: false }
    ]);
    expect(view.conditions.periods.map((row) => row.checked)).toEqual([true, false]);
  });

  test('낙찰 업체 줄은 낙찰 많은 순이고 내 사업장을 빼지 않고 표지를 단다', async () => {
    const view = await ready(GIMHAE_ID);
    if (view.winners.kind !== 'rows') throw new Error('낙찰 업체가 없다');
    const mine = view.winners.rows.filter((row) => row.mine);
    expect(mine.map((row) => row.name)).toEqual(['오뚜기축산']);
    expect(view.winners.rows.map((row) => row.wonCount).slice(0, 3)).toEqual([31, 30, 29]);
  });

  test('학교 표 칸 하나를 못 읽어도 화면은 서고 그 칸만 비운다', async () => {
    const view = await loadArea(
      GIMHAE_ID,
      SEARCH,
      readers(3, {
        readOrganizations: async () => {
          throw new Error('끊김');
        }
      })
    );
    expect(view.kind).toBe('ready');
    if (view.kind !== 'ready') return;
    expect(view.schools.kind).toBe('unread');
    expect(view.awards.kind).toBe('dots');
  });

  test('요약을 못 읽으면 던져 route 오류 경계가 받는다', async () => {
    const failing = readers(1, {
      readSummary: async () => {
        throw new Error('끊김');
      }
    });
    await expect(loadArea(GIMHAE_ID, SEARCH, failing)).rejects.toThrow('끊김');
  });

  test('내 성적 줄은 넣은 공고 많은 순이고 하한선 차를 아는 투찰만 그림 점이 된다', async () => {
    const view = await ready(GIMHAE_ID);
    if (view.record.kind !== 'rows') throw new Error('성적이 없다');
    expect(view.record.rows.map((row) => row.entered)).toEqual([21, 17]);
    expect(view.record.bids.every((bid) => bid.gapPp !== '')).toBe(true);
    expect(view.record.bids.some((bid) => bid.gapPp.startsWith('-'))).toBe(true);
  });

  test('같은 시도 다른 지역은 지금 지역을 빼고 공고 많은 순이다', async () => {
    const view = await ready(YANGSAN_ID);
    if (view.siblings.kind !== 'rows') throw new Error('목록이 없다');
    expect(view.siblings.rows.some((row) => row.id === YANGSAN_ID)).toBe(false);
    expect(view.siblings.rows[0]?.name).toBe('창원시 제한');
  });

  test('사업장이 없는 계정은 열린 공고 판을 읽지 않는다', async () => {
    let asked = false;
    const view = await loadArea(
      GIMHAE_ID,
      SEARCH,
      readers(0, {
        readBoard: async () => {
          asked = true;
          throw new Error('읽으면 안 된다');
        }
      })
    );
    expect(asked).toBe(false);
    expect(view.kind).toBe('ready');
  });

  test('달마다 숫자는 표본이 모자란 달을 `–`로 둔다', async () => {
    const view = await ready(GIMHAE_ID);
    if (view.months.kind !== 'months') throw new Error('달 숫자가 없다');
    expect(view.months.months[0]).toMatchObject({ label: '11월', count: 16, medianText: '–' });
    expect(view.months.months[2]?.medianText).toMatch(/^\+0\.\d{3}%p$/);
  });
});
