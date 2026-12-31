import { describe, expect, test } from 'bun:test';

import { homeResponse, openedRow, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import { closingRow, kst, openAuction } from '@/app/(workspace)/home/__fixtures__/notices';
import type { MyHomeRowWire, MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { countDay, countToday, nextDayNeed, type DayList, type DaySummary } from './day-count';

const NOW = Date.parse(kst(10, 42));
const TODAY = '2026-11-23';
const summary = (hours: Readonly<Record<number, number>> = {}, day = TODAY): DaySummary => ({
  day,
  closingHours: Array.from({ length: 24 }, (_, hour) => hours[hour] ?? 0),
  floor88Count: 0
});
const list = (notices: DayList['notices'], isComplete = true) => ({
  notices,
  isComplete,
  entered: null,
  states: null
});

describe('하루의 넣을 공고 수', () => {
  test('목록을 끝까지 읽었으면 읽은 공고를 세고, 못 읽었으면 서버가 센 시각별 수에서 지난 시각을 뺀다', () => {
    // 11시에 개찰하는 공고는 10시에 마감했다.
    const notices = [openAuction('1', kst(14)), openAuction('2', kst(11))];
    const day = summary({ 9: 4, 13: 340 });
    const whole = countDay(homeResponse(), day, list(notices), NOW);
    expect([whole.openCount, whole.hourCounts]).toEqual([1, null]);
    const part = countDay(homeResponse(), day, list(notices, false), NOW);
    expect([part.openCount, part.hourCounts?.[9], part.hourCounts?.[13]]).toEqual([340, 0, 340]);
  });

  test('다 읽지 못한 날에도 읽은 공고가 마감하면 그 시각이 끝나기 전에 수에서 빠진다', () => {
    // 개찰 시각이라 마감은 한 시간 앞이다. 10시에 둘은 마감했고 하나가 남았으며, 읽은 목록은 13시에서 끊겼다.
    const notices = [kst(11), kst(11, 30), kst(11, 50), kst(14)].map((opensAt, index) =>
      openAuction(String(index), opensAt)
    );
    const day = summary({ 10: 3, 13: 340 });
    const hours = (now: number) =>
      countDay(homeResponse(), day, list(notices, false), now).hourCounts;
    expect([hours(NOW)?.[10], hours(NOW)?.[13]]).toEqual([1, 340]);
    expect(countDay(homeResponse(), day, list(notices, false), NOW).openCount).toBe(341);
    // 끊긴 시각은 서버의 수에서 읽은 공고 가운데 마감한 것만 뺀다.
    expect(hours(Date.parse(kst(13, 5)))?.[13]).toBe(339);
  });

  test('다 읽지 못한 날, 읽은 뒤 마감한 하한율 88% 공고는 그 줄에서도 빠진다', () => {
    // 1번은 10시에 마감했고 2번은 아직 넣을 수 있다.
    const notices = [openAuction('1', kst(11)), openAuction('2', kst(14))];
    const states = new Map([
      ['1', 'floor-rate-excluded' as const],
      ['2', 'floor-rate-excluded' as const]
    ]);
    const day = { ...summary({ 10: 1, 13: 340 }), floor88Count: 60 };
    const count = countDay(homeResponse(), day, { ...list(notices, false), states }, NOW);
    expect(count.floor88Count).toBe(59);
  });

  test('화면을 켜 둔 채 자정을 넘기면 어제의 공고는 모두 마감한 것으로 센다', () => {
    const day = summary({ 13: 340, 23: 2 });
    const midnight = Date.parse(kst(0, 0, '2026-11-24'));
    const before = countDay(homeResponse(), day, list([], false), midnight - 60_000);
    expect(before.openCount).toBe(2);
    expect(countDay(homeResponse(), day, list([], false), midnight).openCount).toBe(0);
  });

  test('오늘 마감하는 내 공고를 모르는 옛 서버의 답이면 넣을 공고만 센다', () => {
    const { closingToday: _, ...home } = homeResponse();
    const count = countDay(home, summary(), list([openAuction('1', kst(14))]), NOW);
    expect(count.notices.map(({ auctionId }) => auctionId)).toEqual(['1']);
  });
});

describe('다음 마감일을 읽을 때', () => {
  const need = (
    notices: DayList['notices'],
    rows: readonly MyHomeRowWire[] = [],
    hours?: Readonly<Record<number, number>>,
    /** 오늘 마감한 내 줄이다. 주지 않으면 그것을 모르는 옛 서버의 답이다. */
    closing?: readonly MyHomeRowWire[]
  ) => {
    const openingDay = { kind: rows.length === 0 ? 'none' : 'rows', day: TODAY, rows };
    const home = homeResponse({
      openingDay: openingDay as unknown as MyHomeV2Response['openingDay'],
      ...(closing === undefined ? {} : { closingToday: closing.map((row) => closingRow(row)) })
    });
    const listed = list(notices, hours === undefined);
    return nextDayNeed(countToday(home, summary(hours), listed, NOW), NOW);
  };
  const soon = openAuction('3', kst(11, 50));

  test('오늘 남은 것이 없으면 그날의 공고까지, 오늘 결과가 있으면 시각별 수만 읽어 보인다', () => {
    expect(need([])).toEqual({ reads: 'notices', isShown: true });
    const opened = openedRow({ openedAt: kst(10) });
    expect(need([], [opened], undefined, [opened])).toEqual({ reads: 'summary', isShown: true });
  });

  test('오늘 개찰만 있고 마감이 없으면 개찰을 기다리는 동안에도 다음 마감일의 공고를 읽어 보인다', () => {
    // 오늘 마감한 줄로 주면 10시 30분에 마감해 11시 30분에 개찰하는 공고다.
    const later = waitingRow({ openedAt: kst(11, 30) });
    expect(need([], [later], undefined, [])).toEqual({ reads: 'notices', isShown: true });
    expect(need([], [later], undefined, [later])).toBeNull();
  });

  test('남은 마감과 내 공고의 개찰이 모두 10분 안이면 보이지는 않고 미리 읽는다', () => {
    expect(need([soon])).toEqual({ reads: 'notices', isShown: false });
    const waiting = waitingRow({ openedAt: kst(10, 50) });
    expect(need([], [waiting])).toEqual({ reads: 'summary', isShown: false });
  });

  test('10분 뒤에도 남은 마감이나 개찰이 있거나, 다 읽지 못한 공고가 남았으면 읽지 않는다', () => {
    expect(need([openAuction('3', kst(14))])).toBeNull();
    expect(need([soon], [waitingRow({ openedAt: kst(11) })])).toBeNull();
    expect(need([soon], [], { 10: 1, 13: 300 })).toBeNull();
  });
});
