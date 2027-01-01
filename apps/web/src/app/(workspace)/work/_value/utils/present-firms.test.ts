import { describe, expect, test } from 'bun:test';

import type { DayGroup } from '@/app/(workspace)/work/_utils/group-notices';
import type { NoticeOwn, OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';
import { firmTableGroups, isFloorExcluded } from './present-firm-table';
import { dayTallies, firmCounts } from './present-firms';

const TODAY = '2026-12-30';
const OFFER = { kind: 'value', value: { percent: '90.281%', won: '5127961' } } as const;

const entered = (businessId: string): OwnLine => ({
  businessId,
  name: businessId,
  own: { entered: { percent: '90.281%', won: '5127961' }, offer: OFFER }
});
const offered = (businessId: string): OwnLine => ({
  businessId,
  name: businessId,
  own: { entered: null, offer: OFFER }
});
const empty = (businessId: string, byFloorRate = false): OwnLine => ({
  businessId,
  name: businessId,
  own: { entered: null, offer: { kind: 'none', byFloorRate } }
});

const OWNS: Readonly<Record<string, NoticeOwn>> = {
  a: { kind: 'ready', lines: [entered('1'), offered('2')] },
  b: { kind: 'ready', lines: [entered('1'), entered('2')] },
  c: { kind: 'ready', lines: [empty('1', true), offered('2')] },
  gone: { kind: 'gone' }
};
const ownOf = (id: string): NoticeOwn => OWNS[id] ?? { kind: 'waiting' };

const FIRMS = [
  { businessId: '1', shortName: '예시푸드' },
  { businessId: '2', shortName: '예시유통' },
  { businessId: '3', shortName: '예시식품' }
];

const line = (id: string) => ({ id }) as NoticeLine;
const day = (key: string, title: string, ...times: readonly (readonly [string, string[]])[]) =>
  ({
    key,
    title,
    count: null,
    times: times.map(([time, ids]) => ({
      key: `${key} ${time}`,
      time,
      closesAt: key === TODAY ? `${TODAY}T01:00:00Z` : null,
      lines: ids.map(line)
    }))
  }) satisfies DayGroup;
const DAYS = [
  day(TODAY, '오늘 마감', ['10:00', ['a', 'b']], ['11:00', ['gone']]),
  day('2026-12-31', '31일 목요일 마감', ['10:00', ['c', 'waiting']]),
  day('', '마감 시각 모름', ['모름', ['waiting']])
];

const countsOf = (
  noticeIds: readonly string[],
  rest = { total: noticeIds.length, hasMore: false }
) => firmCounts({ noticeIds, ownOf, ...rest }, FIRMS);

describe('사업장마다의 공고 수', () => {
  test('넣은 것, 추천이 있는 것, 값이 없는 것을 세고 읽지 못한 공고는 세지 않는다', () => {
    const read = countsOf(['a', 'b', 'c', 'gone', 'waiting']);
    expect(read?.firms.map(({ name, counts }) => [name, counts])).toEqual([
      ['예시푸드', { entered: 2, offer: 0, none: 1 }],
      ['예시유통', { entered: 1, offer: 2, none: 0 }],
      ['예시식품', { entered: 0, offer: 0, none: 0 }]
    ]);
  });

  test('읽은 공고의 값이 모두 왔으면 다 센 것이고, 그사이 마감된 공고도 센 것으로 본다', () => {
    expect(countsOf(['a', 'b', 'gone'])?.partial).toBeNull();
    expect(countsOf([])?.partial).toBeNull();
  });

  test('읽지 않은 공고가 남았거나 값이 아직 안 온 공고가 있으면 어디까지 세었는지 함께 준다', () => {
    expect(countsOf(['a', 'b'], { total: 240, hasMore: true })?.partial).toEqual({
      counted: 2,
      total: 240
    });
    expect(countsOf(['a', 'b', 'waiting'])?.partial).toEqual({ counted: 2, total: 3 });
  });

  test('공고는 있는데 값을 하나도 읽지 못했으면 0건이 아니라 모르는 것이다', () => {
    expect(countsOf(['waiting', 'waiting too'])).toBeNull();
  });

  test('마감하는 날마다 나눠 세고, 셀 것이 없는 날은 세우지 않는다', () => {
    expect(dayTallies(DAYS, TODAY, ownOf, '1')).toEqual([
      {
        key: TODAY,
        name: '오늘',
        total: 2,
        counts: { entered: 2, offer: 0, none: 0 },
        ratio: 1
      },
      {
        key: '2026-12-31',
        name: '31일',
        total: 1,
        counts: { entered: 0, offer: 0, none: 1 },
        ratio: 0.5
      }
    ]);
  });
});

describe('사업장별 추천 표의 묶음', () => {
  test('오늘은 시각만, 다른 날은 날짜를 함께 적고 시각을 모르면 모른다고 적는다', () => {
    const groups = firmTableGroups(DAYS, TODAY, ownOf, ['1', '2', '3']);
    expect(groups.map(({ title }) => title)).toEqual([
      '10:00',
      '11:00',
      '31일 10:00',
      '마감 시각 모름'
    ]);
    expect(groups.map(({ closesAt }) => closesAt !== null)).toEqual([true, true, false, false]);
  });

  test('묶음마다 사업장의 차례대로 넣은 공고를 센다', () => {
    const groups = firmTableGroups(DAYS, TODAY, ownOf, ['1', '2', '3']);
    expect(groups.map(({ entered: counts }) => counts)).toEqual([
      [2, 1, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0]
    ]);
  });

  test('하한율 때문에 추천이 없는 공고를 알아본다', () => {
    expect(isFloorExcluded([empty('1', true), entered('2')])).toBe(true);
    expect(isFloorExcluded([empty('1'), offered('2')])).toBe(false);
  });
});
