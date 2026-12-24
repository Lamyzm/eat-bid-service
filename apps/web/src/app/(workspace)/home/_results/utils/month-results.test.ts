import { describe, expect, test } from 'bun:test';

import { figures, homeResponse, replayFigures } from '@/app/(workspace)/home/__fixtures__/home';
import {
  figuresSummary,
  isMonthUnread,
  landingDay,
  monthCaption,
  monthTotal,
  openedCount,
  resultsView
} from './month-results';

const day = (date: string, won: number, entered = 1) => ({
  day: date,
  figures: figures({ entered, won })
});

describe('이번 달 낙찰 칸의 숫자', () => {
  const mixed = figures({
    entered: 12,
    won: 2,
    aboveFloor: 3,
    belowFloor: 4,
    failed: 1,
    unknown: 1,
    rosterPending: 1
  });

  test('개찰 건수는 낙찰·하한 위·하한미달의 합이고 결과가 정해지지 않은 공고는 뺀다', () => {
    expect(openedCount(mixed)).toBe(9);
  });

  test('요약은 0건인 결과를 빼고 나머지를 자기 이름으로 쓴다', () => {
    expect(figuresSummary(mixed)).toBe(
      '낙찰 2건, 하한 위 3건, 하한미달 4건, 유찰 1건, 명단 나오기 전 1건, 결과 모름 1건'
    );
    expect(figuresSummary(figures({ entered: 1, aboveFloor: 1 }))).toBe('하한 위 1건');
  });

  test('개찰했지만 결과가 정해진 공고가 없으면 개찰이 없다고 하지 않고 상태를 말한다', () => {
    expect(monthCaption(mixed)).toBe('개찰 9건 중');
    expect(monthCaption(figures({ entered: 2, rosterPending: 2 }))).toBe('명단 나오기 전 2건');
    expect(monthCaption(figures({}))).toBe('이번 달은 아직 개찰된 공고가 없어요');
  });

  test('결과 수집이 늦고 이번 달에 읽은 결과가 하나도 없을 때만 못 읽은 달이다', () => {
    const monthOf = (counts: Parameters<typeof figures>[0]) =>
      homeResponse({
        thisMonth: {
          kind: 'rows',
          month: '2026-11',
          figures: figures(counts),
          days: [],
          total: 0,
          rows: []
        }
      });
    expect(isMonthUnread(homeResponse(), ['results'])).toBe(true);
    expect(isMonthUnread(monthOf({ entered: 2, rosterPending: 2 }), ['results'])).toBe(true);
    expect(isMonthUnread(monthOf({ entered: 2, failed: 1, rosterPending: 1 }), ['results'])).toBe(
      false
    );
    expect(isMonthUnread(homeResponse(), [])).toBe(false);
    expect(isMonthUnread(homeResponse(), ['notices'])).toBe(false);
  });

  test('달 합계는 날짜마다의 숫자를 더한 것이다', () => {
    const days = [day('2026-10-02', 1), { day: '2026-10-05', figures: mixed }];
    expect(monthTotal(days)).toEqual({ opened: 10, won: 3 });
    expect(monthTotal([])).toEqual({ opened: 0, won: 0 });
  });

  test('이번 달 개찰이 없어도 지난 기록이 있으면 0건을 보이고 펼칠 수 있다', () => {
    const view = resultsView(
      homeResponse({
        replayWins: {
          kind: 'counted',
          fromMonth: '2025-12',
          throughMonth: '2026-11',
          figures: replayFigures({ compared: 3 }),
          months: []
        }
      })
    );
    expect(view.kind).toBe('month');
    const never = [{ businessId: '1', linked: false, extensionConnectedAt: null }];
    expect(resultsView(homeResponse({ businesses: never })).kind).toBe('no-entries');
    expect(resultsView(homeResponse({ businesses: [] })).kind).toBe('no-business');
  });

  test('옮긴 달에서는 가장 늦은 낙찰 날을, 낙찰이 없으면 가장 늦은 개찰 날을 고른다', () => {
    expect(landingDay([day('2026-10-02', 1), day('2026-10-05', 1), day('2026-10-07', 0)])).toBe(
      '2026-10-05'
    );
    expect(landingDay([day('2026-10-02', 0), day('2026-10-07', 0)])).toBe('2026-10-07');
    expect(landingDay([day('2026-10-02', 0, 0)])).toBeNull();
  });
});
