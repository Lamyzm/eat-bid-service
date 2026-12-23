import { describe, expect, test } from 'bun:test';

import type { MyBusinessesRead } from '@/api/account/server';

import {
  areaDistributionFixture,
  areaSummaryFixture,
  GIMHAE_ID,
  myAreaRecordFixture,
  myAreasOverviewFixture,
  nationalAreasFixture,
  YANGSAN_ID
} from './__fixtures__/areas';
import { loadMyAreas, type MineReaders } from './load-my-areas';
import { presentAreaDistribution } from '@/entities/area-distribution/utils/present-area-distribution';
import { subjectParticle } from './_mine/utils/present-area-list';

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

function readers(count: number, overrides: Partial<MineReaders> = {}): MineReaders {
  const ids = Array.from({ length: count }, (_unused, index) => String(20 + index));
  return {
    readBusinesses: async () => businesses(count),
    readOverview: async ({ period }) => ({
      kind: 'overview',
      response: myAreasOverviewFixture(ids, period)
    }),
    readNational: async ({ period }) => nationalAreasFixture(period),
    readSummary: async ({ eligibilityAreaId, period }) => {
      const response = areaSummaryFixture(eligibilityAreaId, period);
      return response === null ? { kind: 'not-found' } : { kind: 'ok', response };
    },
    readDistribution: async ({ eligibilityAreaId, period }) => {
      const response = areaDistributionFixture(eligibilityAreaId, period);
      return response === null ? { kind: 'not-found' } : { kind: 'ok', response };
    },
    readRecord: async ({ eligibilityAreaId, period }) => {
      const response = myAreaRecordFixture(eligibilityAreaId, ids, period);
      return response === null ? { kind: 'not-found' } : { kind: 'record', response };
    },
    readBoard: async () => ({
      kind: 'board',
      response: { regionPreference: 'unconfirmed', asOf: '2026-11-24T01:40:00Z', rows: [] }
    }),
    ...overrides
  };
}

const search = { period: '12m' as const, biz: null, r: null, sido: null };

describe('내 지역 탭 조립(loadMyAreas)', () => {
  test('열린 공고가 많은 내 지역을 먼저 고르고 같은 시도의 다른 지역을 따로 묶는다', async () => {
    const view = await loadMyAreas(search, readers(3));
    if (view.kind !== 'ready') throw new Error(view.kind);
    expect(view.list.selectedId).toBe(GIMHAE_ID);
    expect(view.list.groups.map((group) => group.heading)).toEqual([
      '사업장이 넣을 수 있는 곳',
      '경남 다른 지역'
    ]);
    expect(view.list.groups[0]?.rows.map((row) => row.name)).toEqual([
      '김해시 제한',
      '양산시 제한',
      '창원시 제한',
      '경남 전체'
    ]);
    // 표본이 모자란 지역은 같은 묶음의 뒤로 가고 숫자 대신 까닭을 든 빈칸이다.
    const others = view.list.groups[1]?.rows ?? [];
    expect(others.at(-1)?.name).toBe('남해군 제한');
    expect(others.at(-1)?.median.kind).toBe('empty');
  });

  test('사업장 1곳 계정은 그 사업장의 지역만 내 지역에 두고 기간 칸 숫자를 요약에서 받는다', async () => {
    const view = await loadMyAreas(search, readers(1));
    if (view.kind !== 'ready') throw new Error(view.kind);
    expect(view.list.groups[0]?.rows).toHaveLength(3);
    expect(view.periodCounts).toEqual([
      { period: '12m', count: 1988 },
      { period: '6m', count: 994 }
    ]);
  });

  test('사업장을 고르면 그 사업장이 넣는 지역만 남고 묶음 머리가 그 이름을 말한다', async () => {
    const view = await loadMyAreas({ ...search, biz: '22' }, readers(3));
    if (view.kind !== 'ready') throw new Error(view.kind);
    expect(view.list.groups[0]?.heading).toBe('업체3이 넣을 수 있는 곳');
    expect(view.list.groups[0]?.rows.map((row) => row.id)).toEqual([YANGSAN_ID, '4904']);
  });

  test('주소의 지역이 목록에 있으면 그 지역 판을 그리고 없으면 첫 지역으로 돌아간다', async () => {
    const chosen = await loadMyAreas({ ...search, r: YANGSAN_ID }, readers(3));
    const stale = await loadMyAreas({ ...search, r: '999' }, readers(3));
    if (chosen.kind !== 'ready' || stale.kind !== 'ready') throw new Error('ready가 아니다');
    expect(chosen.list.selectedId).toBe(YANGSAN_ID);
    expect(stale.list.selectedId).toBe(GIMHAE_ID);
  });

  test('판 칸 하나를 못 읽어도 화면은 서고 그 칸만 비운다', async () => {
    const view = await loadMyAreas(
      search,
      readers(3, {
        readDistribution: async () => {
          throw new Error('끊김');
        },
        readNational: async () => {
          throw new Error('끊김');
        }
      })
    );
    if (view.kind !== 'ready' || 'kind' in view.pane) throw new Error('판이 없다');
    expect(view.pane.distribution.kind).toBe('unread');
    // 전국을 못 읽으면 다른 지역 묶음만 빠진다.
    expect(view.list.groups.map((group) => group.key)).toEqual(['mine']);
  });

  test('답 숫자·분포·줄의 낙찰 값 가운데는 하한율 90% 공고만이고 요약 칸은 이 지역 공고 전체다', async () => {
    const asked: (string | null | undefined)[] = [];
    const view = await loadMyAreas(
      search,
      readers(3, {
        readNational: async ({ period, floorRate }) => {
          asked.push(floorRate);
          const response = nationalAreasFixture(period);
          if (floorRate === undefined || floorRate === null) return response;
          // 하한율 90% 공고만 세면 지역 줄의 공고 수가 줄어든다.
          return {
            ...response,
            sidos: response.sidos.map((sido) => ({
              ...sido,
              areas: sido.areas.map((row) => ({ ...row, awardedCount: Math.round(row.auctionCount * 0.65) }))
            }))
          };
        },
        readDistribution: async ({ eligibilityAreaId, period, floorRate }) => {
          asked.push(`distribution:${floorRate ?? 'none'}`);
          const response = areaDistributionFixture(eligibilityAreaId, period);
          return response === null ? { kind: 'not-found' } : { kind: 'ok', response };
        }
      })
    );
    if (view.kind !== 'ready' || 'kind' in view.pane) throw new Error('판이 없다');
    expect(asked).toContain('90.000');
    expect(asked).toContain('distribution:90.000');
    const gimhae = view.list.groups[0]?.rows.find((row) => row.id === GIMHAE_ID);
    expect(gimhae?.floorCount).toBe(Math.round(1988 * 0.65));
    expect(view.pane.answerSample).toMatch(/^하한율 90% 공고 /);
    expect(view.pane.stats[0]).toEqual({ term: '지난 12달 공고', detail: { kind: 'value', text: '1,988건' } });
  });

  test('등록한 사업장이 없으면 사업장 없음 상태다', async () => {
    const view = await loadMyAreas(search, readers(0));
    expect(view.kind).toBe('no-business');
  });
});

describe('분포 그림 모델(presentAreaDistribution)', () => {
  test('하한선 아래 칸은 하한선 왼쪽 한 칸으로, +0.3%p 위 칸은 그림 밖 건수로 옮긴다', () => {
    const response = areaDistributionFixture(GIMHAE_ID);
    if (response === null) throw new Error('표본 없음');
    const view = presentAreaDistribution({
      response,
      medianPp: '0.0360',
      marks: [{ gapPp: '-0.0150', businessName: '한빛미트', dateText: '12-03', won: false }]
    });
    expect(view.axis).toEqual({ minPp: '-0.05', maxPp: '0.3', ticksPp: ['0', '0.1', '0.2', '0.3'] });
    expect(view.bins[0]).toEqual({ fromPp: '-0.01', toPp: '0', count: 20 });
    expect(view.bins).toHaveLength(31);
    const shown = view.bins.reduce((sum, bin) => sum + bin.count, 0);
    expect(view.total - shown).toBe(view.overflowCount);
    expect(view.overflowCount).toBe(99);
  });
});

describe('주어 조사(subjectParticle)', () => {
  test('끝 글자 받침으로 이·가를 고른다', () => {
    expect(subjectParticle('여우비축산')).toBe('이');
    expect(subjectParticle('한빛미트')).toBe('가');
    expect(subjectParticle('ABC')).toBe('이');
  });
});
