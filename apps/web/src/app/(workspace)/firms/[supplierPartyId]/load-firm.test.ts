import { describe, expect, test } from 'bun:test';

import { bid, profile } from './__fixtures__/firm-profile';
import { loadFirm, scopeQuery, type Dependencies } from './load-firm';

function dependencies(overrides: Partial<Dependencies> = {}): Dependencies {
  return {
    supplierPartyId: '3234',
    search: {},
    readProfile: async () => ({ kind: 'profile', response: profile }),
    readBids: async () => ({
      kind: 'bids',
      response: {
        state: 'ready',
        scope: profile.scope,
        rows: [bid(1)],
        totalCount: 1,
        nextCursor: null,
        meta: {
          asOf: profile.meta.asOf,
          window: profile.meta.window,
          lineage: profile.meta.lineage
        }
      }
    }),
    readBusinesses: async () => ({ kind: 'unread' }),
    ...overrides
  };
}

describe('업체 상세 로더(#1005)', () => {
  test('숫자가 아닌 업체 ID는 읽지 않고 없는 업체다', async () => {
    const view = await loadFirm(
      dependencies({
        supplierPartyId: '03234',
        readProfile: () => {
          throw new Error('읽으면 안 된다');
        }
      })
    );
    expect(view).toEqual({ kind: 'not-found' });
  });

  test('넣은 공고는 머리·요약이 고른 범위를 그대로 1000줄까지 읽는다', async () => {
    let asked: unknown = null;
    const view = await loadFirm(
      dependencies({
        readBids: async (input) => {
          asked = input.query;
          return dependencies().readBids(input);
        }
      })
    );
    expect(view.kind).toBe('ready');
    expect(asked).toEqual({ period: '12m', awardMethod: '31', floorRate: '88.000', limit: 1000 });
  });

  test('머리·요약은 학교 마지막 날·가져간 업체 낙찰 값을 서버가 싣도록 top-details를 함께 요청한다(#1118)', async () => {
    const asked: unknown[] = [];
    await loadFirm(
      dependencies({
        search: { period: '24m' },
        readProfile: async (input) => {
          asked.push(input.query);
          return dependencies().readProfile(input);
        }
      })
    );
    expect(asked).toEqual([
      { period: '24m', bundle: 'most-entered', include: ['top-details', 'collected'] }
    ]);
  });

  test('이용권이 없으면 업체 조회 없음, 첫 계산 전이면 이름만 든 상태다', async () => {
    expect(
      await loadFirm(
        dependencies({
          readProfile: async () => ({ kind: 'profile', response: { state: 'no-pass' } })
        })
      )
    ).toEqual({ kind: 'no-pass' });
    const notYet = {
      ...profile,
      meta: { ...profile.meta, lineage: { ...profile.meta.lineage, buildId: null } }
    };
    expect(
      await loadFirm(
        dependencies({ readProfile: async () => ({ kind: 'profile', response: notYet }) })
      )
    ).toEqual({ kind: 'not-yet', name: '가람축산' });
  });

  test('주소의 범위가 계약을 어기면 기본 범위로 연다', () => {
    expect(scopeQuery({ period: '24m', floorRate: '88' })).toEqual({ bundle: 'most-entered' });
    expect(scopeQuery({ period: '24m', awardMethod: '31', floorRate: '88.000' })).toEqual({
      period: '24m',
      awardMethod: '31',
      floorRate: '88.000',
      bundle: 'most-entered'
    });
  });
});
