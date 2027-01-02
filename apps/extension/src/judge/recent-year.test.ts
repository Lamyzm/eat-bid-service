import { describe, expect, test } from 'bun:test';

import type { PanelRecentYearWire } from '@eatbid/contracts/api/v1/me';

import { recentYear, recentYearIn } from './recent-year';
import type { PanelNoticeFact } from './server-facts';

const figures = (won: number, ours: number | null) => ({
  entered: 40, won, aboveFloor: 0, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0,
  replay: ours === null ? { kind: 'none' } : { kind: 'counted', compared: 30, won: ours, inSample: 0 },
});
const wire = (over: object = {}) => ({
  linked: true,
  // 견준 공고에서 센 내 낙찰이다. 넣은 공고 전체(`figures.won`)보다 작다.
  comparedWon: { total: 9, months: [{ month: '2026-01', won: 0 }, { month: '2026-12', won: 1 }] },
  total: { fromMonth: '2026-01', throughMonth: '2026-12', figures: figures(11, 16) },
  months: [{ month: '2026-01', figures: figures(2, null) }, { month: '2026-12', figures: figures(3, 2) }],
  meta: {},
  ...over,
}) as unknown as PanelRecentYearWire;
const fact = (year?: PanelRecentYearWire) => ({ kind: 'answered', response: { state: 'open', ...(year === undefined ? {} : { recentYear: year }) } }) as unknown as PanelNoticeFact;

describe('최근 1년', () => {
  test('내 낙찰도 eatbid 값의 낙찰처럼 견준 공고에서 센 수를 싣고 견줄 수 없는 달은 비운다', () => {
    expect(recentYear(fact(wire()), undefined)).toEqual({
      state: 'known', mine: 9, ours: 16, compared: 30,
      months: [{ label: '1월', mine: null, ours: null }, { label: '12월', mine: 1, ours: 2 }],
    });
  });

  test('견준 공고가 하나도 없으면 두 건수를 0건이라고 하지 않는다', () => {
    const none = wire({ total: { fromMonth: '2026-01', throughMonth: '2026-12', figures: figures(11, null) }, comparedWon: { total: 0, months: [] }, months: [] });
    expect(recentYear(fact(none), undefined)).toEqual({ state: 'known', mine: null, ours: null, compared: 0, months: [] });
  });

  test('견준 공고의 내 낙찰을 싣지 않은 응답이면 넣은 공고 전체의 수를 대신 세우지 않고 칸을 두지 않는다', () => {
    expect(recentYear(fact(wire({ comparedWon: undefined })), undefined)).toBeNull();
  });

  test('이 사업장의 기록을 못 찾았으면 0건이라고 하지 않는다', () => {
    expect(recentYear(fact(wire({ linked: false })), undefined)).toEqual({ state: 'unlinked' });
  });

  test('앞서 받은 것이 있으면 공고 기록을 기다리지 않고 그것을 보인다', () => {
    expect(recentYear(undefined, wire())).toMatchObject({ mine: 9 });
    expect(recentYear(fact(), wire())).toMatchObject({ mine: 9 });
    expect(recentYearIn(fact(wire()))).toEqual(wire());
  });

  test('묻는 중에는 자리를 지키고, 싣지 않는 옛 서버와 실패면 칸을 두지 않는다', () => {
    expect(recentYear(undefined, undefined)).toEqual({ state: 'pending' });
    expect(recentYear(fact(), undefined)).toBeNull();
    expect(recentYear({ kind: 'unsupported' }, undefined)).toBeNull();
  });
});
