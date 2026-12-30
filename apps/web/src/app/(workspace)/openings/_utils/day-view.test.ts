import { describe, expect, test } from 'bun:test';

import { awarded, myRow, notice, openingDay, SIDO } from '../__fixtures__/opening-day';
import { dayView, firstPick, type DayConditions } from './day-view';
import { myNotices } from './my-notices';
import { openingNotices } from './opening-notice';

const rate = (value: string) => ({ value, unit: 'percentage-points' as const });
const at88 = { floorRate: rate('88.000') };

const NOTICES = openingNotices(
  openingDay([
    awarded('1', { ...at88, floorBaseRate: rate('88.3000'), bidderCount: 40 }),
    awarded('2', { floorBaseRate: rate('90.4000'), bidderCount: 7 }),
    awarded('3', {
      floorBaseRate: rate('90.1000'),
      bidderCount: null,
      sidoCodeValueId: SIDO.busan
    }),
    awarded('4', { ...at88, floorBaseRate: rate('88.1000'), bidderCount: 7 }),
    notice('5', 'failed'),
    notice('6', 'scheduled', { sidoCodeValueId: null, sigunguCodeValueId: null })
  ])
);
const ALL: DayConditions = { sido: null, who: 'all', sort: 'floor' };
const NOBODY = myNotices([], [], String);
const MINE = myNotices([myRow('4', '1', '90.9000'), myRow('2', '1', '90.3000')], [], String);

const view = (over: Partial<DayConditions> = {}, my = NOBODY) =>
  dayView(NOTICES, my, { ...ALL, ...over });
const ids = (items: readonly { readonly notice: { readonly auctionId: string } }[]) =>
  items.map((item) => item.notice.auctionId);

describe('그림과 표가 함께 쓰는 차례', () => {
  test('하한 낮은 순은 90%와 88%를 나누고 상자 안에서 하한이 낮은 공고부터 세운다', () => {
    const { groups, items } = view();
    expect(groups.map(({ group, items: inside }) => [group, ids(inside)])).toEqual([
      [90, ['3', '2']],
      [88, ['4', '1']]
    ]);
    expect(ids(items)).toEqual(['3', '2', '4', '1']);
  });

  test('업체 적은 순은 한 묶음이고, 같은 수는 하한 차례이며, 수를 모르는 공고는 맨 뒤다', () => {
    const { groups, items } = view({ sort: 'bidders' });
    expect(groups.map(({ group }) => group)).toEqual([null]);
    expect(ids(items)).toEqual(['4', '2', '1', '3']);
  });

  test('그림에 없는 공고는 종류별로 묶는다', () => {
    const { hidden, hiddenCount } = view();
    expect(hidden.map(({ kind, items }) => [kind, ids(items)])).toEqual([
      ['scheduled', ['6']],
      ['failed', ['5']]
    ]);
    expect(hiddenCount).toBe(2);
  });

  test('시도로 좁히면 지역을 모르는 공고는 빠진다', () => {
    const { items, hidden } = view({ sido: SIDO.gyeongnam });
    expect(ids(items)).toEqual(['2', '4', '1']);
    expect(hidden.map(({ kind }) => kind)).toEqual(['failed']);
  });

  test('내 공고는 넣은 공고만 남긴다', () => {
    const { items, hiddenCount } = view({ who: 'mine' }, MINE);
    expect([ids(items), hiddenCount]).toEqual([['2', '4'], 0]);
  });
});

describe('처음 골라 두는 공고', () => {
  test('낙찰받은 내 공고가 먼저이고, 없으면 낙찰에 가장 가까운 내 공고다', () => {
    expect(firstPick(view({}, MINE).items, null)?.notice.auctionId).toBe('2');
    const won = myNotices(
      [
        myRow('2', '1', '90.3000'),
        myRow('4', '1', '90.9000', {
          own: { value: myRow('4', '1', '90.9000').own.value, belowFloor: false, won: true }
        })
      ],
      [],
      String
    );
    expect(firstPick(view({}, won).items, null)?.notice.auctionId).toBe('4');
  });

  test('내 공고가 없으면 내 시도에서 업체가 가장 많은 공고, 그것도 없으면 맨 왼쪽이다', () => {
    expect(firstPick(view().items, SIDO.gyeongnam)?.notice.auctionId).toBe('1');
    expect(firstPick(view().items, '9011')?.notice.auctionId).toBe('3');
    expect(firstPick([], null)).toBeNull();
  });
});
