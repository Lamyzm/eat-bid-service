/** @module 책임: 서랍에서 고르는 순서와 그 이름을 정한다. 표의 머리글로 고른 다른 순서도 고르기에 한 줄로 남긴다(#1676). */
import type { FirmSort } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';

import type { FindView } from './find-view';

interface SortChoice {
  readonly id: string;
  readonly label: string;
  readonly sort: FirmSort;
}

const NAMED: readonly { readonly label: string; readonly sort: FirmSort }[] = [
  { label: '참여 업체 평균보다 낙찰이 적은 순', sort: { key: 'share', descending: false } },
  { label: '투찰이 많은 순', sort: { key: 'bids', descending: true } },
  { label: '바로 다음 순위가 많은 순', sort: { key: 'next', descending: true } },
  { label: '최근에 연락한 순', sort: { key: 'last-contact', descending: true } },
  { label: '다시 연락할 날이 빠른 순', sort: { key: 'next-contact', descending: false } }
];

const idOf = ({ key, descending }: FirmSort) => `${key}.${descending ? 'desc' : 'asc'}`;

export function sameSort(left: FirmSort, right: FirmSort): boolean {
  return left.key === right.key && left.descending === right.descending;
}

export function sortName(sort: FirmSort): string {
  return NAMED.find((named) => sameSort(named.sort, sort))?.label ?? '표에서 고른 순서';
}

/** 견줄 값을 모르는 순서는 고르게 하지 않는다. */
function sortable({ key }: FirmSort, view: Pick<FindView, 'grouping' | 'contactsRead'>): boolean {
  if (key === 'share') return view.grouping === 'ready';
  return view.contactsRead || (key !== 'last-contact' && key !== 'next-contact');
}

export function sortChoices(view: Pick<FindView, 'sort' | 'grouping' | 'contactsRead'>) {
  const { sort } = view;
  const named = NAMED.filter((choice) => sortable(choice.sort, view));
  const choices: readonly SortChoice[] = (
    named.some((choice) => sameSort(choice.sort, sort))
      ? named
      : [...named, { label: sortName(sort), sort }]
  ).map((choice) => ({ ...choice, id: idOf(choice.sort) }));
  return { choices, value: idOf(sort) };
}
