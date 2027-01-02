/**
 * @module 책임: 업체 찾기 화면 주소의 묶음, 지역·품목, 보기, 순서, 다시 보이게 한 까닭, 연락 조건, 전화번호 조건, 찾는 이름, 늘린 줄 수를 nuqs parser로 읽는 이름과 기본값을 소유한다. 업체 한 곳을
 * 보고 돌아오면 보던 목록이 그대로 나온다(#1676).
 */
import {
  createParser,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsString,
  parseAsStringLiteral
} from 'nuqs/server';

import type { OperatorFirmSetAsideReason } from '@/api/operator';
import { PLACE_ITEMS } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';

/** 차례대로 많이 넣고 낙찰은 적은 업체, 많이 넣는 업체, 낙찰이 적은 업체, 모든 업체다. */
export const FIRM_GROUPS = ['both', 'many', 'few', 'all'] as const;
export type FirmGroup = (typeof FIRM_GROUPS)[number];

export const FIRM_VIEWS = ['list', 'dots', 'table'] as const;
export type FirmView = (typeof FIRM_VIEWS)[number];

/** 조건 서랍에 서는 차례다. */
export const SET_ASIDE_REASONS = [
  'customer',
  'declined',
  'inactive',
  'few-recommendable',
  'excluded-area',
  'occupied-seat'
] as const satisfies readonly OperatorFirmSetAsideReason[];

/** 켜면 그런 업체만 남는 조건이다. 둘을 함께 켜면 둘 다 맞는 업체만 남는다. */
export const CONTACT_FILTERS = ['contacted', 'due'] as const;
export type ContactFilter = (typeof CONTACT_FILTERS)[number];

export const FIRM_SORT_KEYS = [
  'share',
  'bids',
  'recommendable',
  'awarded',
  'average',
  'next',
  'amount',
  'last',
  'name',
  'place',
  'last-contact',
  'next-contact'
] as const;
export type FirmSortKey = (typeof FIRM_SORT_KEYS)[number];

export interface FirmSort {
  readonly key: FirmSortKey;
  readonly descending: boolean;
}

/** 모든 지역과 품목을 함께 보는 자리다. */
export const EVERY_PLACE = 'all';

const PLACE_KEY = new RegExp(`^(?:0|[1-9]\\d{0,18})\\.(?:${PLACE_ITEMS.join('|')})$`, 'u');

/** 주소를 손으로 고쳐 없는 값이 되면 고르지 않은 것으로 읽는다. */
const parseAsPlace = createParser({
  parse: (value: string) => (value === EVERY_PLACE || PLACE_KEY.test(value) ? value : null),
  serialize: (value: string) => value
});

const parseAsFirmSort = createParser<FirmSort>({
  parse: (value) => {
    const [name, direction] = value.split('.');
    const key = FIRM_SORT_KEYS.find((candidate) => candidate === name);
    if (key === undefined || (direction !== 'asc' && direction !== 'desc')) return null;
    return { key, descending: direction === 'desc' };
  },
  serialize: ({ key, descending }) => `${key}.${descending ? 'desc' : 'asc'}`,
  eq: (left, right) => left.key === right.key && left.descending === right.descending
});

/** 목록과 표가 처음에, 그리고 `더 보기`마다 보이는 줄 수다. */
export const ROWS = 15;

const parseAsRows = createParser({
  parse: (value: string) => {
    const rows = Number(value);
    return Number.isSafeInteger(rows) && rows > ROWS ? rows : null;
  },
  serialize: String
});

export const firmListSearchParsers = {
  group: parseAsStringLiteral(FIRM_GROUPS).withDefault('both'),
  // 고르지 않았으면 업체가 가장 많은 곳을 화면이 고른다.
  place: parseAsPlace,
  view: parseAsStringLiteral(FIRM_VIEWS).withDefault('list'),
  // 처음 순서는 기준이 있는지에 따라 달라 화면이 정한다.
  sort: parseAsFirmSort,
  shown: parseAsArrayOf(parseAsStringLiteral(SET_ASIDE_REASONS)).withDefault([]),
  contact: parseAsArrayOf(parseAsStringLiteral(CONTACT_FILTERS)).withDefault([]),
  // 켜면 전화번호가 적힌 업체만 남는다.
  phone: parseAsBoolean.withDefault(false),
  q: parseAsString.withDefault(''),
  // 업체 한 곳을 보고 돌아와도 늘린 줄과 보던 자리가 남는다.
  rows: parseAsRows.withDefault(ROWS)
};

export interface FirmListSearch {
  readonly group: FirmGroup;
  readonly place: string | null;
  readonly view: FirmView;
  readonly sort: FirmSort | null;
  /** 처음에는 빼 두는 까닭 가운데 다시 보이게 한 것이다. */
  readonly shown: OperatorFirmSetAsideReason[];
  readonly contact: ContactFilter[];
  readonly phone: boolean;
  readonly q: string;
  /** 지금까지 늘린 줄 수다. */
  readonly rows: number;
}

/** 주소에서 바꿀 것만 담는다. null이면 처음 값으로 돌린다. */
export type FirmListChange = {
  readonly [Key in keyof FirmListSearch]?: FirmListSearch[Key] | null;
};

/** 다른 업체가 나오게 바꾸면 늘린 줄 수를 처음으로 돌린다. 순서만 바꾸거나 줄을 늘릴 때는 그대로 둔다. */
export function withFirstRows(change: FirmListChange): FirmListChange {
  return Object.keys(change).every((key) => key === 'sort' || key === 'rows')
    ? change
    : { ...change, rows: null };
}
