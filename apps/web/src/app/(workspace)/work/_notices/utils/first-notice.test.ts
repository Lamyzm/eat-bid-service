import { describe, expect, test } from 'bun:test';
import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';

import { notice } from '@/app/(workspace)/work/__fixtures__/notices';
import { firstNotice, type ValueRowOf } from './first-notice';

const row = (cell: object) =>
  ({
    auctionId: '1',
    national: { state: 'not-computed' },
    businesses: [{ businessId: '1', cell }]
  }) as unknown as NoticeValueRowWire;
const VALUE = row({
  state: 'value',
  method: 'market-pick',
  position: { baseRelativeRate: { value: '90.0120' }, amount: { amount: '1000', currency: 'KRW' } }
});
const absent = (state: string) => row({ state });
const rowsOf =
  (rows: Readonly<Record<string, NoticeValueRowWire | null>>): ValueRowOf =>
  (id) =>
    rows[id] ?? null;

const idOf = (picked: ReturnType<typeof firstNotice>) =>
  picked === null || picked === 'waiting' ? picked : picked.auctionAttemptId;

const NOTICES = [
  notice('1', { floorRate: { value: '88.000', unit: 'percentage-points' } }),
  notice('2'),
  notice('3')
];

describe('카드에 먼저 세울 공고(first-notice)', () => {
  test('하한율 88% 공고가 첫 줄이면 값이 있는 첫 공고를 고른다', () => {
    const rows = rowsOf({
      '1': absent('floor-rate-excluded'),
      '2': absent('not-computed'),
      '3': VALUE
    });
    expect(idOf(firstNotice(NOTICES, rows))).toBe('3');
  });

  test('공고를 열면 값이 나오는 공고는 값이 있는 공고로 본다', () => {
    const rows = rowsOf({ '1': absent('not-offered'), '2': absent('not-opened'), '3': VALUE });
    expect(idOf(firstNotice(NOTICES, rows))).toBe('2');
  });

  test('이용권이 없으면 가려진 값이 있는 첫 공고를 고른다', () => {
    const rows = rowsOf({
      '1': absent('floor-rate-excluded'),
      '2': absent('no-pass'),
      '3': absent('no-pass')
    });
    expect(idOf(firstNotice(NOTICES, rows))).toBe('2');
  });

  test('값이 있는 공고가 하나도 없으면 목록의 첫 공고를 고른다', () => {
    const rows = rowsOf({ '1': absent('floor-rate-excluded'), '2': null, '3': null });
    expect(idOf(firstNotice(NOTICES, rows))).toBe('1');
    expect(firstNotice([], rows)).toBeNull();
  });

  test('값의 답이 오기 전에는 고르지 않아 카드가 나중에 바뀌지 않는다', () => {
    expect(firstNotice(NOTICES, () => 'waiting')).toBe('waiting');
    const late: ValueRowOf = (id) => (id === '1' ? absent('floor-rate-excluded') : 'waiting');
    expect(firstNotice(NOTICES, late)).toBe('waiting');
  });

  test('이어 읽은 쪽은 보지 않아 보던 카드가 바뀌지 않는다', () => {
    const page = Array.from({ length: 101 }, (_, index) => notice(String(index + 1)));
    const rows: ValueRowOf = (id) => (id === '101' ? 'waiting' : absent('not-computed'));
    expect(idOf(firstNotice(page, rows))).toBe('1');
  });
});
