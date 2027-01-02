import { describe, expect, test } from 'bun:test';

import { TODAY } from '@/app/(admin)/admin/firms/__fixtures__/calls';
import { firm, firmListResponse } from '@/app/(admin)/admin/firms/__fixtures__/firms';
import {
  EVERY_PLACE,
  ROWS,
  type FirmListSearch
} from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';

import { changedConditions, conditionSwitches } from './conditions';
import { contactNote, contactsOf } from './contacts';
import { findView } from './find-view';
import { countsRecommendable, reasonsOf } from './set-aside';
import { firmRows } from './firm-rows';

const CONTACTS = contactsOf(
  [
    {
      supplierPartyId: '1',
      contacted: true,
      lastContactedOn: '2026-12-28',
      nextContactOn: '2027-01-05'
    },
    {
      supplierPartyId: '2',
      contacted: true,
      lastContactedOn: '2027-01-04',
      nextContactOn: '2027-01-09'
    },
    { supplierPartyId: '3', contacted: false, lastContactedOn: null, nextContactOn: '2027-01-02' }
  ],
  TODAY
);
const FIRST: FirmListSearch = {
  group: 'all',
  place: EVERY_PLACE,
  view: 'list',
  sort: null,
  shown: [],
  contact: [],
  phone: false,
  q: '',
  rows: ROWS
};
const response = firmListResponse({ firms: ['1', '2', '3', '4'].map((id) => firm(id)) });

function view(search: Partial<FirmListSearch>, contacts: typeof CONTACTS | null = CONTACTS) {
  return findView({
    rows: firmRows(response, contacts, null),
    grouping: 'ready',
    reasons: reasonsOf(response),
    recommendableCounted: countsRecommendable(response),
    occupied: new Map(),
    contactsRead: contacts !== null,
    phonesRead: false,
    search: { ...FIRST, ...search }
  });
}
const ids = (shown: ReturnType<typeof view>) =>
  shown.listed.map(({ firm: { supplierPartyId } }) => supplierPartyId);
const textOf = (reason: string) => ({ hide: `${reason} 빼기`, show: `${reason} 보기`, mark: '' });

describe('연락 조건', () => {
  test('연락한 업체만 보면 최근에 연락한 업체부터 선다', () => {
    expect(ids(view({ contact: ['contacted'] }))).toEqual(['2', '1']);
  });

  test('오늘까지 연락할 업체만 보면 오늘과 지난 날의 업체가 날이 빠른 순으로 선다', () => {
    expect(ids(view({ contact: ['due'] }))).toEqual(['3', '1']);
    expect(ids(view({ contact: ['contacted', 'due'] }))).toEqual(['1']);
  });

  test('연락 조건을 켜면 바뀐 조건에 적고, 그 조건의 처음 순서는 바뀐 순서로 적지 않는다', () => {
    const search: FirmListSearch = { ...FIRST, contact: ['due'] };
    expect(changedConditions(view(search), search, textOf).map(({ label }) => label)).toEqual([
      '오늘까지 연락할 업체만'
    ]);
  });

  test('통화 목록을 읽지 못했으면 연락 조건 없이 보이고 켜고 끄지 못하게 한다', () => {
    const search: FirmListSearch = {
      ...FIRST,
      contact: ['contacted'],
      sort: { key: 'last-contact', descending: true }
    };
    const unread = view(search, null);
    expect(ids(unread)).toHaveLength(4);
    expect(unread.sort).toEqual(unread.firstSort);
    expect(changedConditions(unread, search, textOf)).toEqual([]);
    const [contacted] = conditionSwitches(unread, search, textOf);
    expect(contacted).toMatchObject({ on: false, disabled: true });
  });

  test('연락한 날과 연락할 날을 차례로 적는다', () => {
    const note = (id: string) => contactNote(CONTACTS.get(id)!, TODAY);
    expect(note('1')).toEqual(['12월 28일 연락', '오늘 다시 연락']);
    expect(note('3')).toEqual(['다시 연락할 날이 지났어요']);
  });
});
