import { describe, expect, test } from 'bun:test';

import type { OperatorListedFirm } from '@/api/operator';
import { CHUNCHEON, firm, firmListResponse } from '@/app/(admin)/admin/firms/__fixtures__/firms';
import { ROWS, type FirmListSearch } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';

import { conditionSwitches, changedConditions } from './conditions';
import { contactsOf } from './contacts';
import { findView } from './find-view';
import { firmRows } from './firm-rows';
import { countsRecommendable, reasonsOf } from './set-aside';

/** 지역을 아직 고르지 않은 첫 화면이다. */
const FIRST: FirmListSearch = {
  group: 'all',
  place: null,
  view: 'list',
  sort: null,
  shown: [],
  contact: [],
  phone: false,
  q: '',
  rows: ROWS
};
const IN_CHUNCHEON: Partial<OperatorListedFirm> = {
  mainAreaCodeValueId: CHUNCHEON.codeValueId,
  items: { kind: 'known', items: ['곡류'] }
};
const few = { setAside: ['few-recommendable' as const] };

// 처음에는 대전이 더 많고, 추천이 나오는 공고가 적은 업체까지 보이면 춘천이 더 많다.
const response = firmListResponse({
  firms: [
    firm('1'),
    firm('2'),
    firm('3', few),
    firm('4', { setAside: ['few-recommendable', 'inactive'] }),
    firm('5', { setAside: ['customer'] }),
    firm('6', IN_CHUNCHEON),
    ...['7', '8', '9'].map((id) => firm(id, { ...IN_CHUNCHEON, ...few }))
  ]
});
const contacts = contactsOf(
  ['1', '3', '5', '7'].map((supplierPartyId) => ({
    supplierPartyId,
    contacted: true,
    lastContactedOn: '2026-12-30',
    nextContactOn: null
  })),
  '2027-01-02'
);

const viewOf = (search: FirmListSearch) =>
  findView({
    rows: firmRows(response, contacts, null),
    grouping: 'ready',
    reasons: reasonsOf(response),
    recommendableCounted: countsRecommendable(response),
    occupied: new Map(),
    contactsRead: true,
    phonesRead: false,
    search
  });
const textOf = (reason: string) => ({ hide: `${reason} 빼기`, show: `${reason} 보기`, mark: '' });
const switchOf = (search: FirmListSearch, id: string) =>
  conditionSwitches(viewOf(search), search, textOf).find((item) => item.id === id)!;
const after = (search: FirmListSearch, change: object) =>
  ({ ...search, ...change }) as FirmListSearch;

describe('빼는 까닭 켜고 끄기', () => {
  test('지역을 고르지 않은 첫 화면에서도 보던 곳에 머물러 적힌 수만큼 늘고 준다', () => {
    const first = viewOf(FIRST);
    const off = after(FIRST, switchOf(FIRST, 'few-recommendable').toggle);
    const opened = viewOf(off);
    expect([first, opened].map(({ place, listed }) => [place?.name, listed.length])).toEqual([
      [first.place?.name, 2],
      [first.place?.name, 3]
    ]);
    expect(switchOf(FIRST, 'few-recommendable').count).toBe(1);

    const [undone] = changedConditions(opened, off, textOf);
    for (const change of [switchOf(off, 'few-recommendable').toggle, undone!.undo]) {
      expect(viewOf(after(off, change)).listed).toHaveLength(2);
    }
  });

  test('연락 조건을 켠 채로는 연락한 업체 가운데서 까닭마다 세고, 바꾸면 그만큼 달라진다', () => {
    const search: FirmListSearch = { ...FIRST, contact: ['contacted'] };
    const before = viewOf(search).listed.length;
    const counts = ['customer', 'few-recommendable', 'inactive'].map((id) => {
      const { count, toggle } = switchOf(search, id);
      expect(viewOf(after(search, toggle)).listed.length - before).toBe(count!);
      return count;
    });
    expect(counts).toEqual([1, 1, 0]);
  });
});
