import { describe, expect, test } from 'bun:test';

import { homeResponse, openedRow, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import { closingRow, kst, openAuction } from '@/app/(workspace)/home/__fixtures__/notices';
import type { MyHomeRowWire, MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { clockBoard, faceNote, nextText, sideNote } from './clock-board';
import { countDay, countToday, type DayList, type DaySummary } from './day-count';

const NOW = Date.parse(kst(10, 42));
const TODAY = '2026-11-23';
const TOMORROW = '2026-11-24';
const summary = (day: string, hours: Readonly<Record<number, number>> = {}) =>
  ({
    day,
    closingHours: Array.from({ length: 24 }, (_, hour) => hours[hour] ?? 0),
    floor88Count: 0
  }) satisfies DaySummary;
/** 끝까지 읽은 목록이다. */
const whole = (notices: DayList['notices']) => ({
  notices,
  isComplete: true,
  entered: null,
  states: null
});

const openingDay = (rows: readonly MyHomeRowWire[]) =>
  ({ kind: 'rows', day: TODAY, rows }) as unknown as MyHomeV2Response['openingDay'];

function board({
  listed = [],
  rows = [],
  closing = rows,
  next = null,
  connected = true
}: {
  readonly listed?: DayList['notices'];
  /** 오늘 개찰하는 내 줄이다. */
  readonly rows?: readonly MyHomeRowWire[];
  /** 오늘 마감하는 공고의 내 줄이다. 따로 주지 않으면 오늘 개찰하는 줄과 같다. */
  readonly closing?: readonly MyHomeRowWire[];
  readonly next?: Parameters<typeof clockBoard>[0]['nextDay'];
  readonly connected?: boolean;
}) {
  const home = homeResponse({
    openingDay: rows.length === 0 ? { kind: 'none' } : openingDay(rows),
    closingToday: closing.map((row) => closingRow(row)),
    businesses: [{ businessId: '1', linked: true, extensionConnectedAt: connected ? kst(9) : null }]
  });
  return clockBoard({
    home,
    picked: [],
    now: NOW,
    unread: {},
    today: countToday(home, summary(TODAY), whole(listed), NOW),
    nextDay: next
  });
}

describe('시계 칸의 판', () => {
  test('아직 마감하지 않은 시각의 수를 더하면 오늘 넣을 공고의 수다', () => {
    const { slots, total } = board({
      listed: [openAuction('1', kst(12)), openAuction('2', kst(14)), openAuction('3', kst(14))],
      rows: [
        openedRow({ auctionId: '8', openedAt: kst(10) }),
        waitingRow({ auctionId: '9', openedAt: kst(14) })
      ]
    });
    const left = slots.filter(({ state }) => state !== 'past').map(({ count }) => count);
    expect(left).toEqual([1, 2]);
    expect(total.count).toBe(3);
  });

  test('오늘 남은 첫 마감까지 센다. 결과가 들어오는 중이면 그 시각의 건수도 말한다', () => {
    const listed = [openAuction('1', kst(14)), openAuction('2', kst(14))];
    expect(nextText(board({ listed }))).toEqual({ title: '다음 마감까지', main: null, sub: null });
    const rows = [openedRow({ auctionId: '9', openedAt: kst(10) })];
    expect(nextText(board({ listed, rows })).sub).toBe('13:00에 2건');
  });

  test('오늘 마감이 모두 지났으면 내가 넣은 공고의 개찰까지 센다', () => {
    const shown = board({ rows: [waitingRow({ openedAt: kst(11) })] });
    expect(shown.phase).toBe('mid');
    expect(nextText(shown)).toEqual({ title: '다음 개찰까지', main: null, sub: '11:00에 1건' });
  });

  test('오늘 남은 마감이 없으면 다음 마감일의 시각과 공고를 보인다', () => {
    const day = summary(TOMORROW, { 10: 3, 13: 2 });
    const listed = [openAuction('5', kst(11, 0, TOMORROW))];
    const shown = board({
      next: {
        summary: day,
        count: countDay(homeResponse(), day, whole(listed), NOW)
      }
    });
    expect(shown).toMatchObject({
      phase: 'off',
      day: TOMORROW,
      message: '오늘 남은 마감이 없어요'
    });
    expect(shown.total.title).toBe('내일 넣을 공고');
    expect(nextText(shown)).toEqual({
      title: '다음 마감',
      main: '내일 10시',
      sub: '11월 24일 화요일, 3건'
    });
    expect(sideNote(shown)).toBe('오늘 남은 마감이 없어요');
  });

  test('오늘이 다 끝났으면 오늘 결과를 남긴 채 다음 마감일만 말한다', () => {
    const shown = board({
      rows: [openedRow({ openedAt: kst(10) })],
      next: { summary: summary('2026-11-27', { 10: 7 }), count: null }
    });
    expect(shown).toMatchObject({ phase: 'late', day: TODAY, message: null });
    expect(nextText(shown)).toEqual({
      title: '다음 마감',
      main: '금요일 10시',
      sub: '11월 27일, 7건'
    });
  });

  test('오늘 마감은 없고 오늘 개찰만 있는 날은 다음 마감일을 보이고, 개찰하는 공고는 목록에 따로 둔다', () => {
    const day = summary(TOMORROW, { 10: 1 });
    const listed = [openAuction('5', kst(11, 0, TOMORROW))];
    const next = { summary: day, count: countDay(homeResponse(), day, whole(listed), NOW) };
    for (const row of [
      openedRow({ auctionId: '7', openedAt: kst(10) }),
      waitingRow({ auctionId: '7', openedAt: kst(15) })
    ]) {
      const shown = board({ rows: [row], closing: [], next });
      expect(shown).toMatchObject({ day: TOMORROW, message: '오늘 남은 마감이 없어요' });
      expect(shown.slots.map(({ hour, count }) => [hour, count])).toEqual([[10, 1]]);
      expect(shown.total).toMatchObject({ title: '내일 넣을 공고', count: 1 });
      expect(shown.others.map(({ auctionId }) => auctionId)).toEqual(['7']);
      // 다이얼이 내일이라 남은 개찰은 오늘 것이라고 밝힌다.
      expect(nextText(shown)).toEqual(
        row.state.kind === 'opened'
          ? { title: '다음 마감', main: '내일 10시', sub: '11월 24일 화요일, 1건' }
          : { title: '다음 개찰까지', main: null, sub: '오늘 15:00에 1건' }
      );
    }
  });

  test('다음 마감일도 없으면 어제 마감한 공고의 결과를 오늘 결과로 센다', () => {
    const shown = board({ rows: [openedRow({ openedAt: kst(10) })], closing: [] });
    expect(shown).toMatchObject({ phase: 'late', slots: [], message: '오늘 남은 마감이 없어요' });
    expect(shown.total).toMatchObject({ title: '오늘 결과', count: 1 });
  });

  test('오늘 개찰한 공고 수는 지난 시각의 공고와 오늘 개찰하는 다른 공고를 더한 것이다', () => {
    const today = openedRow({ auctionId: '8', openedAt: kst(10) });
    const shown = board({
      listed: [openAuction('1', kst(14))],
      rows: [
        openedRow({ auctionId: '7', openedAt: kst(9) }),
        today,
        waitingRow({ auctionId: '6', openedAt: kst(10) })
      ],
      closing: [today]
    });
    const past = shown.slots
      .filter(({ state }) => state === 'past')
      .flatMap((slot) => slot.notices);
    expect(shown.others.map(({ auctionId }) => auctionId)).toEqual(['7', '6']);
    expect(past.length + shown.others.length).toBe(shown.opened);
  });

  test('앞으로 마감하는 공고가 하나도 없으면 다음 마감을 지어내지 않는다', () => {
    expect(nextText(board({}))).toEqual({ title: '다음 마감', main: '–', sub: null });
  });

  test('모든 사업장이 크롬 확장을 연결하지 않았으면 그 말을 한다', () => {
    const listed = [openAuction('1', kst(14))];
    expect(board({ listed, connected: false }).message).toContain('크롬 확장');
    expect(board({ listed }).message).toBeNull();
  });

  test('접힌 칸의 한마디는 결과가 들어오는 중에도 이용권이 없다고 말하고, 할 말이 없으면 비운다', () => {
    const shown = board({
      listed: [openAuction('1', kst(14))],
      rows: [openedRow({ openedAt: kst(10) })]
    });
    expect(shown.phase).toBe('mid');
    expect(faceNote(shown)).toBeNull();
    const [notice] = shown.notices.filter(({ isOpen }) => isOpen);
    expect(faceNote({ ...shown, notices: [{ ...notice!, valueState: 'no-pass' }] })).toBe(
      'eatbid 추천 이용권 없음'
    );
  });

  test('접힌 칸의 한마디는 수집이 멈춘 시각, 확장 안내, 오늘 낙찰의 차례로 하나만 고른다', () => {
    const shown = board({ listed: [openAuction('1', kst(14))], connected: false });
    const noteWith = (
      line: { readonly label: string; readonly value: string; readonly isStopped: boolean },
      message = shown.message
    ) =>
      faceNote({
        ...shown,
        message,
        total: { ...shown.total, lines: [{ ...line, isWon: false, isKey: true }] }
      });
    const stopped = { label: '결과 마지막 수집', value: '어제 18:30', isStopped: true };
    const won = { label: '오늘 낙찰', value: '2건', isStopped: false };
    expect(noteWith(stopped)).toBe('결과 마지막 수집 어제 18:30');
    expect(noteWith(won)).toBe('넣은 공고는 크롬 확장을 연결하면 개찰 전에도 나와요');
    expect(noteWith(won, null)).toBe('오늘 낙찰 2건');
  });

  test('펼친 칸의 한 줄은 결과가 들어오는 중이면 개찰한 공고 수를 말한다', () => {
    const listed = [openAuction('1', kst(14))];
    const rows = [
      openedRow({ auctionId: '8', openedAt: kst(10) }),
      waitingRow({ auctionId: '9', openedAt: kst(10) })
    ];
    expect(sideNote(board({ listed, rows }))).toBe('개찰한 공고 2건');
    expect(sideNote(board({ listed }))).toBe('시각을 누르면 그 시각 공고로 가요');
  });
});
