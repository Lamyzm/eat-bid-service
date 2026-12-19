import { describe, expect, test } from 'bun:test';

import { RESULTS_NOW, myLedgerResponse } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentLedgerGroups } from './present-ledger-groups';

const ids = ['101', '102', '103'];
const response = myLedgerResponse({
  businessIds: [],
  allBusinessIds: ids,
  month: null,
  result: null,
  cursor: null,
  ids: [],
  include: true
});
const businessOrder = new Map(ids.map((id, index) => [id, index]));
const present = (mode: 'all' | 'filtered' | 'before') =>
  presentLedgerGroups({
    rows: response.rows,
    before: response.beforeOpening?.rows ?? [],
    mode,
    businessName: (id) => `사업장 ${id}`,
    now: RESULTS_NOW,
    businessOrder
  });
const groups = present('all');

describe('결과 목록 날 묶음', () => {
  test('개찰 늦은 날이 위이고 오늘 묶음 머리는 오늘을 붙이며 개찰 전 줄을 오늘 묶음 끝 한 줄로 다음 시각과 함께 접는다', () => {
    const [today, yesterday] = groups;
    expect(today?.head.title).toBe('오늘 12-14 (월)');
    expect(today?.rows.at(-1)).toEqual({
      kind: 'fold',
      key: 'fold-2026-12-14',
      text: '개찰 전 4건 · 다음 개찰은 13:00',
      continued: false
    });
    expect(today?.rows.some((row) => row.kind === 'row' && row.beforeOpening)).toBe(false);
    expect(yesterday?.head.title).toBe('12-11 (금)');
  });

  test('개찰 전 칩을 고르면 개찰 전 줄만 날마다 늘어놓고 접은 한 조각은 두지 않는다(#1113)', () => {
    const listed = present('before');
    const rows = listed.flatMap((group) => group.rows);
    expect(rows.length).toBe(response.beforeOpening?.rows.length ?? -1);
    expect(
      rows.every((row) => row.kind === 'row' && row.beforeOpening && row.result.text === '개찰 전')
    ).toBe(true);
    expect(listed.every((group) => group.head.summary === '')).toBe(true);
    // 머리 수는 칩과 같은 줄 수다.
    expect(
      listed.reduce((sum, group) => sum + Number.parseInt(group.head.count, 10), 0)
    ).toBe(rows.length);
  });

  test('다른 결과 칩을 고르면 접은 개찰 전 줄을 두지 않고, 시간이 지나 개찰한 줄은 개찰 전으로 세우지 않는다', () => {
    const filtered = present('filtered');
    expect(filtered.flatMap((group) => group.rows).some((row) => row.kind === 'fold')).toBe(false);
    const later = presentLedgerGroups({
      rows: response.rows,
      before: response.beforeOpening?.rows ?? [],
      mode: 'before',
      businessName: (id) => `사업장 ${id}`,
      now: '2026-12-14T04:30:00Z',
      businessOrder
    });
    // 13:30 KST에는 13:00 줄이 개찰했고 14:00 줄만 남는다.
    expect(
      later.flatMap((group) => group.rows).map((row) => row.kind === 'row' && row.time)
    ).toEqual(['14:00']);
  });

  test('오늘 개찰한 줄이 아직 없어도 오늘 묶음에 접은 개찰 전 한 줄이 선다', () => {
    const [today] = presentLedgerGroups({
      rows: response.rows.filter((row) => !row.openedAt.startsWith('2026-12-14')),
      before: response.beforeOpening?.rows ?? [],
      mode: 'all',
      businessName: (id) => `사업장 ${id}`,
      now: RESULTS_NOW,
      businessOrder
    });
    expect(today?.head).toMatchObject({ title: '오늘 12-14 (월)', count: '' });
    expect(today?.rows.map((row) => row.kind)).toEqual(['fold']);
  });

  test('같은 공고의 둘째 사업장 줄은 이어진 줄이고 첫 줄은 아니다', () => {
    const rows = groups.flatMap((group) => group.rows);
    const continued = rows.flatMap((row) => (row.kind === 'row' && row.continued ? [row] : []));
    expect(continued.length).toBeGreaterThan(0);
    for (const row of continued) {
      const index = rows.indexOf(row);
      const previous = rows[index - 1];
      expect(previous?.kind === 'row' ? previous.auctionId : null).toBe(row.auctionId);
    }
  });

  test('머리의 공고 수는 사업장 줄이 아니라 공고를 센다', () => {
    const [, yesterday] = groups;
    const auctions = new Set(
      yesterday?.rows.flatMap((row) => (row.kind === 'row' ? [row.auctionId] : []))
    );
    expect(yesterday?.head.count).toBe(`${auctions.size}건`);
  });

  test('머리의 갈래 수는 공고 하나를 한 갈래로만 세어 합이 공고 수와 같다', () => {
    for (const group of groups.filter((entry) => entry.rows.some((row) => row.kind === 'row'))) {
      const sum = group.head.summary
        .split(' · ')
        .filter((part) => part !== '')
        .reduce((total, part) => total + Number(part.split(' ').at(-1)), 0);
      expect(`${sum}건`).toBe(group.head.count);
    }
  });
});
