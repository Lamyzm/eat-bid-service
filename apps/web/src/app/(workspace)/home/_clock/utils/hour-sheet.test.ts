import type { MyHomeOpeningDayWire } from '@eatbid/contracts/api/v2/me';
import { describe, expect, test } from 'bun:test';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { openedRow, value, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import { waitingNoticesOfHome } from '@/app/(workspace)/home/_utils/notices';
import { hourSheet, waitingColumns, waitingDetail } from './hour-sheet';

type OpeningDay = Extract<MyHomeOpeningDayWire, { kind: 'rows' }>;

const NOW = instantMilliseconds('2026-11-23T01:42:00Z');

function dayOf(
  rows: OpeningDay['rows'],
  hours: readonly number[],
  next: string | null
): OpeningDay {
  return {
    kind: 'rows',
    day: '2026-11-23',
    today: true,
    auctionCount: rows.length,
    resulted: 0,
    rosterPending: 0,
    beforeOpening: 0,
    hours: hours.map((hour) => ({
      hour,
      auctionCount: rows.length,
      resulted: 0,
      rosterPending: 0,
      beforeOpening: 0
    })),
    next: next === null ? null : { openedAt: next, day: '2026-11-23', auctionCount: 1 },
    rows
  };
}

const notices = (count: number) =>
  waitingNoticesOfHome(
    Array.from({ length: count }, (_, index) =>
      waitingRow({ businessId: String(count - index), state: { submitted: value('90.0000') } })
    )
  );

describe('바늘이 가리킨 시간대의 자료', () => {
  test('개찰 시각이 하나면 그 시각을, 여럿이면 시간대를 머리에 쓰고 시각마다 나눈다', () => {
    const one = dayOf([waitingRow({ openedAt: '2026-11-23T02:00:00Z' })], [11], null);
    expect(hourSheet(one, 11, NOW).title).toBe('11:00 개찰 1건');
    const two = dayOf(
      [
        waitingRow({ auctionId: '2', openedAt: '2026-11-23T02:30:00Z' }),
        waitingRow({ auctionId: '1', openedAt: '2026-11-23T02:00:00Z' })
      ],
      [11],
      null
    );
    const sheet = hourSheet(two, 11, NOW);
    expect(sheet.title).toBe('11시 개찰 2건');
    expect(sheet.groups.map((group) => [group.time, group.count])).toEqual([
      ['11:00', 1],
      ['11:30', 1]
    ]);
  });

  test('보조 글은 남은 시간, 개찰 전, 결과 대기, 낙찰, 결과 나옴을 나눠 말한다', () => {
    const eleven = '2026-11-23T02:00:00Z';
    const noteOf = (rows: OpeningDay['rows'], hour: number, now = NOW) =>
      hourSheet(dayOf(rows, [hour], eleven), hour, now).note;
    expect(noteOf([waitingRow({ openedAt: eleven })], 11)).toEqual({
      kind: 'countdown',
      openedAt: eleven
    });
    expect(noteOf([waitingRow({ openedAt: '2026-11-23T04:00:00Z' })], 13)).toEqual({
      kind: 'text',
      text: '아직 개찰 전이에요'
    });
    expect(
      noteOf([waitingRow({ openedAt: eleven })], 11, instantMilliseconds('2026-11-23T02:05:00Z'))
    ).toEqual({ kind: 'text', text: '개찰은 끝났고 결과를 기다리고 있어요' });
    expect(noteOf([openedRow({ state: { result: 'roster-pending', own: null } })], 10)).toEqual({
      kind: 'text',
      text: '개찰은 끝났고 결과를 기다리고 있어요'
    });
    expect(noteOf([openedRow({ state: { result: 'won' } })], 10)).toEqual({
      kind: 'text',
      text: '1건 낙찰됐어요'
    });
    expect(noteOf([openedRow({})], 10)).toEqual({ kind: 'text', text: '결과가 나왔어요' });
    expect(noteOf([openedRow({ auctionId: '1' }), openedRow({ auctionId: '2' })], 10)).toEqual({
      kind: 'text',
      text: '2건 모두 결과가 나왔어요'
    });
  });

  test('개찰한 공고 가운데 일부만 결과가 나왔으면 몇 건이 나왔는지 말한다', () => {
    const at = '2026-11-23T01:00:00Z';
    const rows = [
      openedRow({ auctionId: '1', openedAt: at }),
      openedRow({ auctionId: '2', openedAt: at, state: { result: 'roster-pending' } }),
      waitingRow({ auctionId: '3', openedAt: at })
    ];
    expect(hourSheet(dayOf(rows, [10], null), 10, NOW).note).toEqual({
      kind: 'text',
      text: '3건 중 1건 결과가 나왔어요'
    });
  });

  test('다른 날 개찰이면 날짜로 말한다', () => {
    const rows = [waitingRow({ openedAt: '2026-11-24T00:00:00Z' })];
    const tomorrow = { ...dayOf(rows, [9], null), day: '2026-11-24', today: false };
    expect(hourSheet(tomorrow, 9, NOW).note).toEqual({
      kind: 'text',
      text: '내일 개찰 예정이에요'
    });
    const later = { ...tomorrow, day: '2026-11-27' };
    expect(hourSheet(later, 9, NOW).note).toEqual({ kind: 'text', text: '27일 개찰 예정이에요' });
  });

  test('품목 여럿은 쉼표를 붙여 쓰고, 모르는 품목과 투찰 업체 수는 지어내지 않는다', () => {
    const [notice] = notices(1);
    expect(waitingDetail({ ...notice!, itemLabel: '농산물 , 수산물', bidderCount: 44 })).toBe(
      '농산물, 수산물, 44곳 참여'
    );
    expect(waitingDetail({ ...notice!, itemLabel: null, bidderCount: null })).toBe('품목 미표시');
  });

  test('네 곳까지는 등록 차례의 열로 세우고 다섯 곳부터는 열로 세우지 않는다', () => {
    expect(waitingColumns(notices(4), ['1', '2', '3', '4', '5'])).toEqual(['1', '2', '3', '4']);
    expect(waitingColumns(notices(5), ['1', '2', '3', '4', '5'])).toBeNull();
  });
});
