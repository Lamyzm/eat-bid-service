import type { MyHomeOpeningDayWire } from '@eatbid/contracts/api/v2/me';
import { describe, expect, test } from 'bun:test';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { homeResponse, openedRow, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import {
  clockFace,
  clockTitle,
  clockView,
  dialHours,
  firstHour,
  nextTime,
  nextOpening,
  clockFullTitle,
  hourOfNow
} from './opening-clock';

type OpeningDay = Extract<MyHomeOpeningDayWire, { kind: 'rows' }>;

const NOW = instantMilliseconds('2026-11-23T01:42:00Z');
const ELEVEN = '2026-11-23T02:00:00Z';
const HALF_PAST = '2026-11-23T02:30:00Z';

/** 10시 결과 1건, 11시 2건(11:00 1건·11:30 1건)이다. */
const openingDay: OpeningDay = {
  kind: 'rows',
  day: '2026-11-23',
  today: true,
  auctionCount: 3,
  resulted: 1,
  rosterPending: 0,
  beforeOpening: 2,
  hours: [
    { hour: 10, auctionCount: 1, resulted: 1, rosterPending: 0, beforeOpening: 0 },
    { hour: 11, auctionCount: 2, resulted: 0, rosterPending: 0, beforeOpening: 2 }
  ],
  next: { openedAt: ELEVEN, day: '2026-11-23', auctionCount: 1 },
  rows: [
    openedRow({ auctionId: '1', openedAt: '2026-11-23T01:00:00Z' }),
    waitingRow({ auctionId: '2', openedAt: ELEVEN }),
    waitingRow({ auctionId: '3', openedAt: HALF_PAST, businessId: '1' }),
    waitingRow({ auctionId: '3', openedAt: HALF_PAST, businessId: '2' })
  ]
};
const view = { kind: 'opening-day', openingDay } as const;
const at = (text: string) => instantMilliseconds(text);

describe('다음 개찰까지 칸의 말', () => {
  test('10시 42분에 11시 개찰이면 18분과 그 시각 공고 수를 보인다', () => {
    expect(clockFace(view, NOW, [])).toEqual({ main: '18분', sub: '11:00에 1건', countsTo: null });
  });

  test('응답을 받은 뒤 11시가 지나면 받은 줄에서 11시 30분을 다음으로 고른다', () => {
    const later = at('2026-11-23T02:00:01Z');
    expect(nextOpening(openingDay, later)).toEqual({
      openedAt: HALF_PAST,
      day: '2026-11-23',
      auctionCount: 1
    });
    expect(clockFace(view, later, []).main).toBe('30분');
  });

  test('개찰이 10분 남으면 초까지 세고, 그 시각이 되면 다음 개찰로 넘어가 다시 분으로 센다', () => {
    const countsTo = (text: string) => clockFace(view, at(text), []).countsTo;
    expect(countsTo('2026-11-23T01:49:00Z')).toBeNull();
    expect(countsTo('2026-11-23T01:50:00Z')).toBe(ELEVEN);
    expect(countsTo('2026-11-23T01:59:00Z')).toBe(ELEVEN);
    expect(clockFace(view, at(ELEVEN), [])).toEqual({
      main: '30분',
      sub: '11:30에 1건',
      countsTo: null
    });
  });

  test('오늘 개찰이 모두 끝나고 앞으로 개찰도 없으면 오늘은 끝이라고 한다', () => {
    expect(clockFace(view, at('2026-11-23T03:00:00Z'), [])).toEqual({
      main: '오늘은 끝',
      sub: '오늘 3건',
      countsTo: null
    });
  });

  test('다음 개찰이 내일이면 큰 글은 시까지만 쓰고 그 시각 공고를 센다', () => {
    const tomorrow: OpeningDay = {
      ...openingDay,
      day: '2026-11-24',
      today: false,
      auctionCount: 34,
      next: { openedAt: '2026-11-24T00:30:00Z', day: '2026-11-24', auctionCount: 5 }
    };
    expect(clockFace({ kind: 'opening-day', openingDay: tomorrow }, NOW, [])).toEqual({
      main: '내일 9시',
      sub: '09:30에 5건',
      countsTo: null
    });
  });

  test('오늘 결과를 보는 동안 다음 개찰이 다른 날이면 그 시각 공고만 센다', () => {
    const over: OpeningDay = {
      ...openingDay,
      rows: [],
      next: { openedAt: '2026-11-27T00:30:00Z', day: '2026-11-27', auctionCount: 5 }
    };
    expect(clockFace({ kind: 'opening-day', openingDay: over }, NOW, [])).toEqual({
      main: '27일 9시',
      sub: '09:30에 5건',
      countsTo: null
    });
  });
});

describe('시간대 구슬', () => {
  test('개찰 전·결과 대기·결과 나옴을 나누고 개찰 시각이 지난 공고는 대기로 본다', () => {
    const states = (now: number) => dialHours(openingDay, now).map((entry) => entry.state);
    expect(states(NOW)).toEqual(['resulted', 'before']);
    expect(states(at('2026-11-23T02:10:00Z'))).toEqual(['resulted', 'before']);
    expect(states(at('2026-11-23T02:31:00Z'))).toEqual(['resulted', 'awaiting']);
  });

  test('명단이 아직 없는 시간대는 결과 대기다', () => {
    const pending: OpeningDay = {
      ...openingDay,
      hours: [{ hour: 10, auctionCount: 2, resulted: 1, rosterPending: 1, beforeOpening: 0 }]
    };
    expect(dialHours(pending, NOW)[0]?.state).toBe('awaiting');
  });

  test('바늘은 다음 개찰 시간대를, 개찰이 끝났으면 첫 시간대를 가리킨다', () => {
    expect(firstHour(openingDay, NOW)).toBe(11);
    expect(firstHour({ ...openingDay, next: null, rows: [] }, NOW)).toBe(10);
  });

  test('목록이 처음 보일 시각은 시간대가 아니라 다음 개찰의 분까지이고, 이 날 남은 개찰이 없으면 없다', () => {
    expect(nextTime(openingDay, NOW)).toBe('11:00');
    expect(nextTime(openingDay, at('2026-11-23T02:10:00Z'))).toBe('11:30');
    const tomorrow = { openedAt: '2026-11-24T01:00:00Z', day: '2026-11-24', auctionCount: 1 };
    expect(nextTime({ ...openingDay, next: tomorrow, rows: [] }, NOW)).toBeNull();
  });
});

describe('펼친 시계의 제목과 고리', () => {
  test('오늘과 내일을 나눠 하루의 공고 수를 말한다', () => {
    const view = { kind: 'opening-day', openingDay } as const;
    expect(clockFullTitle(view, NOW)).toBe('오늘 내 공고 3건');
    expect(clockFullTitle(view, at('2026-11-22T01:42:00Z'))).toBe('내일 내 공고 3건');
  });

  test('앞 사업장의 숫자를 들고 기다리는 동안에는 건수를 쓰지 않는다', () => {
    const view = { kind: 'opening-day', openingDay } as const;
    expect(clockFullTitle(view, NOW, false)).toBe('오늘 내 공고');
  });

  test('확장을 연결하지 않았으면 결과를 말한다', () => {
    const day = { ...openingDay, auctionCount: 1 };
    expect(clockFullTitle({ kind: 'results-only', openingDay: day }, NOW)).toBe(
      '오늘 나온 내 결과 1건'
    );
    expect(clockFullTitle({ kind: 'results-only', openingDay: null }, NOW)).toBe('오늘 내 결과');
  });

  test('고리는 그날에만 지금 시각까지 찬다', () => {
    expect(hourOfNow(openingDay, NOW)).toBe(10.7);
    expect(hourOfNow(openingDay, at('2026-11-22T01:42:00Z'))).toBeNull();
    expect(hourOfNow(null, NOW)).toBeNull();
  });
});

describe('다음 개찰까지 칸의 갈래', () => {
  const disconnected = [{ businessId: '1', linked: true, extensionConnectedAt: null }];

  test('사업장이 없으면 사업장을 넣는 칸이 된다', () => {
    const empty = clockView(homeResponse({ businesses: [] }));
    expect(empty.kind).toBe('no-business');
    expect(clockTitle(empty)).toBe('내 사업장');
  });

  test('확장을 연결하지 않았으면 나온 결과만 센다', () => {
    const results = clockView(homeResponse({ businesses: disconnected, openingDay }));
    expect(clockTitle(results)).toBe('오늘 내 결과');
    expect(clockFace(results, NOW, [])).toEqual({
      main: '1건',
      sub: '오늘 나온 결과',
      countsTo: null
    });
  });

  test('확장을 연결하지 않았으면 명단을 기다리는 공고를 구슬과 목록에서도 뺀다', () => {
    const pending = { state: { result: 'roster-pending' as const } };
    const day: OpeningDay = {
      ...openingDay,
      rosterPending: 2,
      beforeOpening: 0,
      hours: [
        { hour: 10, auctionCount: 2, resulted: 1, rosterPending: 1, beforeOpening: 0 },
        { hour: 11, auctionCount: 1, resulted: 0, rosterPending: 1, beforeOpening: 0 }
      ],
      rows: [
        openedRow({ auctionId: '1', openedAt: '2026-11-23T01:00:00Z' }),
        openedRow({ auctionId: '2', openedAt: '2026-11-23T01:00:00Z', ...pending }),
        openedRow({ auctionId: '3', openedAt: ELEVEN, ...pending })
      ]
    };
    const results = clockView(homeResponse({ businesses: disconnected, openingDay: day }));
    if (results.kind !== 'results-only' || results.openingDay === null) throw new Error('결과 칸');
    expect(clockFace(results, NOW, []).main).toBe('1건');
    expect(dialHours(results.openingDay, NOW)).toEqual([{ hour: 10, count: 1, state: 'resulted' }]);
    expect(results.openingDay.rows.map((row) => row.auctionId)).toEqual(['1']);

    const waiting = { ...day, resulted: 0 };
    expect(clockView(homeResponse({ businesses: disconnected, openingDay: waiting }))).toEqual({
      kind: 'results-only',
      openingDay: null
    });
  });

  test('확장을 연결하지 않았고 오늘 결과가 없어도 넣은 적이 있으면 오늘 내 결과 0건이다', () => {
    const quiet = clockView(homeResponse({ businesses: disconnected }));
    expect(quiet).toEqual({ kind: 'results-only', openingDay: null });
    expect(clockFace(quiet, NOW, []).main).toBe('0건');
  });

  test('결과 수집이 늦어 오늘 결과를 하나도 못 읽었으면 0건이라고 하지 않는다', () => {
    const quiet = clockView(homeResponse({ businesses: disconnected }));
    expect(clockFace(quiet, NOW, ['results'])).toEqual({
      main: null,
      sub: '오늘 나온 결과',
      countsTo: null
    });
    expect(clockFace(quiet, NOW, ['notices']).main).toBe('0건');
    const read = clockView(homeResponse({ businesses: disconnected, openingDay }));
    expect(clockFace(read, NOW, ['results']).main).toBe('1건');
  });

  test('넣은 적이 없거나, 확장을 연결했는데 앞으로 개찰할 공고가 없으면 오늘 내 공고 0건이다', () => {
    const never = clockView(
      homeResponse({ businesses: [{ businessId: '1', linked: false, extensionConnectedAt: null }] })
    );
    expect(clockFace(never, NOW, [])).toEqual({ main: '0건', sub: '넣은 공고', countsTo: null });
    const connected = clockView(homeResponse());
    expect(clockTitle(connected)).toBe('오늘 내 공고');
    expect(clockFace(connected, NOW, [])).toEqual({
      main: '0건',
      sub: '넣은 공고',
      countsTo: null
    });
  });

  test('결과 수집이 늦은 날, 넣은 적이 있으면 확장을 연결했어도 오늘 내 공고를 0건이라고 하지 않는다', () => {
    const connected = clockView(homeResponse());
    expect(clockFace(connected, NOW, ['results'])).toEqual({
      main: null,
      sub: '넣은 공고',
      countsTo: null
    });
    const never = clockView(
      homeResponse({ businesses: [{ businessId: '1', linked: false, extensionConnectedAt: null }] })
    );
    expect(clockFace(never, NOW, ['results']).main).toBe('0건');
  });
});
