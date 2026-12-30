import type { MyHomeRowWire } from '@eatbid/contracts/api/v2/me';
import { describe, expect, test } from 'bun:test';

import { figures, homeResponse, openedRow } from '@/app/(workspace)/home/__fixtures__/home';
import type { NewResults } from './new-results';
import { figuresOfDay, firstLanding, noticesInHome } from './result-days';

function month(rows: readonly MyHomeRowWire[], days: Readonly<Record<string, number>>) {
  return homeResponse({
    thisMonth: {
      kind: 'rows',
      month: '2026-11',
      figures: figures({ entered: rows.length }),
      days: Object.entries(days).map(([day, entered]) => ({
        day,
        figures: figures({ entered, won: day === '2026-11-20' ? 1 : 0 })
      })),
      rows
    } as never
  });
}

const row = (auctionId: string, openedAt: string, publishedAt: string | null = null) =>
  openedRow({ auctionId, openedAt, state: { publishedAt } });

const freshOn = (...days: readonly string[]): NewResults => ({
  count: days.length,
  latestPublishedAt: '2026-11-23T01:30:00Z',
  auctionIds: new Set(),
  days: new Map(days.map((day) => [day, 1])),
  complete: true
});

describe('펼친 달력이 처음 고르는 날과 그날의 줄', () => {
  const rows = [
    row('1', '2026-11-20T01:00:00Z'),
    row('2', '2026-11-22T01:00:00Z', '2026-11-22T02:00:00Z'),
    row('3', '2026-11-23T01:00:00Z')
  ];

  test('새 결과가 있으면 가장 늦은 그날, 없으면 오늘, 오늘 개찰이 없으면 가장 늦은 낙찰 날이다', () => {
    const home = month(rows, { '2026-11-20': 1, '2026-11-22': 1, '2026-11-23': 1 });
    expect(firstLanding(home, freshOn('2026-11-22', '2026-11-20'), null).day).toBe('2026-11-22');
    expect(firstLanding(home, null, null).day).toBe('2026-11-23');
    expect(firstLanding(month(rows, { '2026-11-20': 1, '2026-11-22': 1 }), null, null).day).toBe(
      '2026-11-20'
    );
    expect(firstLanding(homeResponse(), null, null)).toEqual({ month: '2026-11', day: null });
  });

  test('새 결과가 지난달에만 있으면 지난달을 연다', () => {
    const home = month(rows, { '2026-11-23': 1 });
    expect(firstLanding(home, freshOn('2026-10-30', '2026-10-28'), null)).toEqual({
      month: '2026-10',
      day: '2026-10-30'
    });
  });

  test('막대에서 누른 날을 열되, 새 결과가 지난달에 있으면 지난달을 먼저 연다', () => {
    const home = month(rows, { '2026-11-20': 1, '2026-11-22': 1, '2026-11-23': 1 });
    expect(firstLanding(home, null, '2026-11-20').day).toBe('2026-11-20');
    expect(firstLanding(home, freshOn('2026-11-22'), '2026-11-20').day).toBe('2026-11-20');
    expect(firstLanding(home, freshOn('2026-10-30'), '2026-11-20')).toEqual({
      month: '2026-10',
      day: '2026-10-30'
    });
  });

  test('홈 응답에 그날 줄이 다 있으면 그대로 쓰고, 상한에서 잘렸으면 모자란 목록을 보이지 않는다', () => {
    expect(noticesInHome(month(rows, { '2026-11-20': 1 }), '2026-11-20')).toHaveLength(1);
    expect(noticesInHome(month(rows, { '2026-11-20': 2 }), '2026-11-20')).toBeNull();
    expect(noticesInHome(month(rows, { '2026-11-20': 1 }), '2026-10-05')).toBeNull();
  });

  test('한 공고에 여러 사업장이 넣은 줄은 공고 하나로 센다', () => {
    const shared = [
      row('9', '2026-11-20T01:00:00Z'),
      openedRow({ auctionId: '9', businessId: '2', openedAt: '2026-11-20T01:00:00Z' })
    ];
    expect(noticesInHome(month(shared, { '2026-11-20': 1 }), '2026-11-20')).toHaveLength(1);
    expect(noticesInHome(month(shared, { '2026-11-20': 2 }), '2026-11-20')).toBeNull();
  });

  test('건수는 달력의 그날 숫자이고 없는 날은 지어내지 않는다', () => {
    const { thisMonth } = month(rows, { '2026-11-20': 4 });
    if (thisMonth.kind !== 'rows') throw new Error('줄이 있는 달이어야 한다');
    expect(figuresOfDay(thisMonth.days, '2026-11-20')?.entered).toBe(4);
    expect(figuresOfDay(thisMonth.days, '2026-11-21')).toBeNull();
  });
});
