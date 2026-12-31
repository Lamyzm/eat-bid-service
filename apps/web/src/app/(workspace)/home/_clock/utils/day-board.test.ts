import { describe, expect, test } from 'bun:test';

import { openedRow, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import { closingRow, kst, openAuction } from '@/app/(workspace)/home/__fixtures__/notices';
import {
  awaitedHour,
  dayPhase,
  firstClosingOf,
  hourSlots,
  nextClosingDay,
  nextStopOf
} from './day-board';
import { dayNotices, type DayNoticesInput } from './day-notices';
import type { DayOpenings } from './day-openings';

const NOW = Date.parse(kst(10, 42));
const DAY = '2026-11-23';
const read = (input: Partial<DayNoticesInput>) =>
  dayNotices({
    now: NOW,
    listed: [],
    rows: [],
    countedHours: [],
    entered: null,
    states: null,
    ...input
  });
const openings = (input: Partial<DayOpenings> = {}): DayOpenings => ({
  results: [],
  waiting: [],
  ...input
});

/** 10시에 마감해 개찰을 기다리는 공고와, 9시에 마감해 10시에 개찰한 공고다. */
const waiting = closingRow(waitingRow({ auctionId: '2', openedAt: kst(11) }));
const opened = closingRow(openedRow({ auctionId: '1', openedAt: kst(10) }));

describe('시각 줄의 구슬', () => {
  test('마감한 시각, 다음 시각, 그 뒤의 시각을 나누고 마감 시각마다 센다', () => {
    const slots = hourSlots({
      notices: read({
        rows: [opened, waiting],
        listed: [
          openAuction('3', kst(14)),
          openAuction('4', kst(14, 30)),
          openAuction('5', kst(16))
        ]
      }),
      hourCounts: null
    });
    expect(slots.map(({ hour, count, state }) => [hour, count, state])).toEqual([
      [9, 1, 'past'],
      [10, 1, 'past'],
      [13, 2, 'next'],
      [15, 1, 'ahead']
    ]);
    expect(awaitedHour(slots)).toBe(13);
  });

  describe('마감한 시각 아래의 한마디', () => {
    const noteOf = (...rows: DayNoticesInput['rows']) =>
      hourSlots({ notices: read({ rows }), hourCounts: null })[0]?.note?.text;
    const at = { openedAt: kst(10) };
    const won = closingRow(openedRow({ auctionId: '5', ...at, state: { result: 'won' } }));
    const pending = closingRow(waitingRow({ auctionId: '6', ...at }));
    const later = closingRow(waitingRow({ auctionId: '7', openedAt: kst(11) }), kst(9));
    const unknown = closingRow(openedRow({ auctionId: '8', ...at, state: { result: 'unknown' } }));

    test('모든 공고가 같은 상태면 그 상태를, 낙찰이 있으면 그 건수를 말한다', () => {
      expect(noteOf(later)).toBe('개찰 전');
      expect(noteOf(pending)).toBe('명단 나오기 전');
      expect(noteOf(opened)).toBe('낙찰 없음');
      expect(noteOf(won, opened, pending)).toBe('낙찰 1건');
    });

    test('섞인 시각은 더 나아간 공고의 수를 말하고, 결과 표시가 없는 공고도 나온 결과로 센다', () => {
      expect(noteOf(opened, pending)).toBe('결과 나옴 1건');
      expect(noteOf(opened, pending, later)).toBe('결과 나옴 1건');
      expect(noteOf(unknown, pending)).toBe('결과 나옴 1건');
      expect(noteOf(unknown, later)).toBe('결과 나옴 1건');
      expect(noteOf(pending, later)).toBe('명단 나오기 전 1건');
    });

    test('모두 나왔어도 낙찰 표시가 없는 공고가 있으면 낙찰 없음이라고 하지 않는다', () => {
      expect(noteOf(unknown)).toBe('결과 모름');
      expect(noteOf(unknown, opened)).toBe('결과 모름 1건');
    });
  });

  test('아직 마감하지 않은 시각에는 한마디가 없다', () => {
    const notices = read({ listed: [openAuction('3', kst(14))] });
    expect(hourSlots({ notices, hourCounts: null })[0]?.note).toBeNull();
  });

  test('모두 마감했으면 개찰을 기다리는 첫 시각을 가리키고, 개찰도 끝났으면 가리킬 시각이 없다', () => {
    const slots = (rows: DayNoticesInput['rows']) =>
      hourSlots({ notices: read({ rows }), hourCounts: null });
    expect(awaitedHour(slots([opened, waiting]))).toBe(10);
    expect(awaitedHour(slots([opened]))).toBeNull();
  });

  test('공고가 아주 많아 다 읽지 못한 날에는 서버가 센 수를 쓰고, 지난 시각에는 내가 넣은 공고를 센다', () => {
    const hourCounts = Array.from({ length: 24 }, (_, hour) => ({ 13: 210, 15: 130 })[hour] ?? 0);
    const slots = hourSlots({
      notices: read({ rows: [opened], listed: [openAuction('3', kst(14))] }),
      hourCounts
    });
    expect(slots.map(({ hour, count, state }) => [hour, count, state])).toEqual([
      [9, 1, 'past'],
      [13, 210, 'next'],
      [15, 130, 'ahead']
    ]);
    expect(slots[2]?.notices).toEqual([]);
  });
});

describe('하루의 때와 다음 마감', () => {
  test('넣을 공고와 오늘 개찰하는 내 공고로 하루를 네 때로 나눈다', () => {
    const results = ['above-floor' as const];
    const left = [kst(11)];
    expect(dayPhase({ openCount: 3 }, openings())).toBe('before');
    expect(dayPhase({ openCount: 3 }, openings({ waiting: left }))).toBe('before');
    expect(dayPhase({ openCount: 3 }, openings({ results }))).toBe('mid');
    expect(dayPhase({ openCount: 0 }, openings({ results, waiting: left }))).toBe('mid');
    expect(dayPhase({ openCount: 0 }, openings({ waiting: left }))).toBe('mid');
    expect(dayPhase({ openCount: 0 }, openings({ results }))).toBe('late');
    expect(dayPhase({ openCount: 0 }, openings())).toBe('off');
  });

  test('다음은 아직 남은 첫 마감이고, 같은 시각의 공고를 함께 센다', () => {
    const notices = read({
      rows: [opened],
      listed: [openAuction('3', kst(14)), openAuction('4', kst(14)), openAuction('5', kst(14, 30))]
    });
    expect(nextStopOf({ day: DAY, notices }, openings({ waiting: [kst(11)] }))).toEqual({
      kind: 'closing',
      day: DAY,
      hour: 13,
      at: kst(13),
      count: 2
    });
  });

  test('남은 마감이 없으면 내가 넣은 공고의 첫 개찰이고, 그것도 없으면 다음이 없다', () => {
    const notices = read({ rows: [opened, waiting] });
    expect(
      nextStopOf({ day: DAY, notices }, openings({ waiting: [kst(11), kst(11), kst(12)] }))
    ).toEqual({ kind: 'opening', day: DAY, hour: 11, at: kst(11), count: 2 });
    expect(nextStopOf({ day: DAY, notices }, openings())).toBeNull();
  });

  test('다음 마감일의 첫 마감은 서버가 센 시각별 수에서 고른다', () => {
    const counts = Array.from({ length: 24 }, (_, hour) => (hour >= 10 && hour <= 11 ? 3 : 0));
    expect(firstClosingOf('2026-11-24', counts)).toMatchObject({ hour: 10, at: null, count: 3 });
    expect(firstClosingOf('2026-11-24', counts.fill(0))).toBeNull();
  });

  test('다음 마감일은 오늘 뒤에 공고가 있는 첫날이다', () => {
    const days = [
      { day: '2026-11-23', count: 4 },
      { day: '2026-11-24', count: 0 },
      { day: '2026-11-26', count: 2 }
    ];
    expect(nextClosingDay(days, DAY)).toBe('2026-11-26');
    expect(nextClosingDay(days, '2026-11-26')).toBeNull();
  });
});
