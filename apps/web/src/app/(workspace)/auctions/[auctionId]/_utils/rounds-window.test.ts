import { describe, expect, test } from 'bun:test';

import { datedText, narrowDatedText } from './clock-text';
import { noticeFacts } from './facts';
import type { Notice } from './notice';
import { recentDay, type Round } from './round';
import { reachesNow, yearBasis } from './rounds-window';

const TODAY = '2026-12-31T05:00:00Z';
const openedOn = (openedAt: string, monthDay: string) => ({ openedAt, monthDay }) as Round;

describe('회차 창의 끝', () => {
  test('개찰한 달 뒤로 11달 안에 이번 달이 들면 오늘까지 이어진 창이다', () => {
    expect(reachesNow('2026-12-30T02:00:00Z', TODAY)).toBe(true);
    expect(reachesNow('2026-01-05T02:00:00Z', TODAY)).toBe(true);
    expect(reachesNow('2025-12-25T02:00:00Z', TODAY)).toBe(false);
  });

  test('달은 한국 시각으로 센다', () => {
    // 한국에서는 2026년 1월 1일 0시 30분이다.
    expect(reachesNow('2025-12-31T15:30:00Z', TODAY)).toBe(true);
  });

  test('개찰 시각을 모르면 오늘까지의 창을 읽는다', () => {
    expect(reachesNow(null, TODAY)).toBe(true);
  });
});

describe('회차의 날짜에 붙는 해', () => {
  test('오늘까지 이어진 창은 해가 바뀌어도 가장 최근 회차와 견준다', () => {
    const last = openedOn('2026-12-30T02:00:00Z', '12월 30일');
    const before = openedOn('2025-06-14T02:00:00Z', '6월 14일');
    const basis = yearBasis([before, last], last.openedAt, '2027-01-02T05:00:00Z');
    expect(recentDay(last, basis)).toBe('12월 30일');
    expect(recentDay(before, basis)).toBe('25년 6월 14일');
  });

  test('오래된 창은 창의 끝이 같은 해여도 해를 적는다', () => {
    const open = openedOn('2025-01-20T02:00:00Z', '1월 20일');
    const end = openedOn('2025-11-20T02:00:00Z', '11월 20일');
    expect(recentDay(open, yearBasis([open, end], open.openedAt, TODAY))).toBe('25년 1월 20일');
  });

  test('머리 줄과 좁은 값표도 아래 칸과 같은 해를 붙인다', () => {
    const openedAt = '2025-12-25T02:00:00Z';
    const basis = yearBasis([{ openedAt } as Round], openedAt, TODAY);
    const notice = {
      itemLabel: '육류',
      openedAt,
      baseAmount: '1000000',
      floorRate: null
    } as Notice;
    expect(noticeFacts(notice, basis)[1]).toBe('25년 12월 25일 목요일 11:00 개찰');
    expect(narrowDatedText(openedAt, basis)).toBe('25.12.25');
    expect(narrowDatedText(openedAt, openedAt)).toBe('12월 25일');
  });

  test('해를 넘겨 개찰할 공고에는 해를 붙이지 않는다', () => {
    expect(datedText('2027-01-04T02:00:00Z', '2026-12-30T02:00:00Z')).toBe('1월 4일');
  });

  test('해는 한국 날짜로 견준다', () => {
    expect(datedText('2025-12-31T15:30:00Z', TODAY)).toBe('1월 1일');
    expect(datedText('2025-12-31T14:30:00Z', TODAY)).toBe('25년 12월 31일');
  });

  test('견줄 회차가 없으면 날짜만 적는다', () => {
    expect(yearBasis([], null, TODAY)).toBeUndefined();
    expect(recentDay(openedOn('2025-01-20T02:00:00Z', '1월 20일'), undefined)).toBe('1월 20일');
  });
});
