/**
 * @module 책임: 넣을 공고 주소가 갖는 화면 상태(고른 사업장과 거름)의 이름과 읽는 법을 소유한다. 열린 칸(`open`)은 펼침판 부품이 스스로 읽고 쓴다. 손으로 고친
 * 주소의 틀린 값은 그 조건만 버린다 — 서버에 보내면 400이라 화면 전체가 실패가 된다.
 */
import {
  AUCTION_ITEM_ATOMS,
  openAuctionListQuerySchema,
  type AuctionItemAtom
} from '@eatbid/contracts/api/v1/auctions';
import {
  createParser,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsString,
  parseAsStringLiteral
} from 'nuqs/server';

import { BUSINESS_IDS_SEARCH_KEY, businessIdsParser } from '@/shared/lib/business-ids-search';

/** 최근 넣은 지역이나 품목을 끄고 모두 보는 고름이다. 주소에 아무것도 없는 처음 상태와 다르다. */
const EVERYTHING = 'all';
const DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
/** 찾기 글의 상한이다(목록 계약과 같다). */
export const MAX_SEARCH_LENGTH = 64;

function idsOf(text: string): readonly string[] | null {
  const ids = [...new Set(text.split(','))];
  // 번호의 범위와 개수는 목록 계약이 정한 그대로다. 넘치면 서버가 400을 낸다.
  return openAuctionListQuerySchema.shape.eligibilityArea.safeParse(ids).success ? ids : null;
}

const same = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((id, index) => id === right[index]);

const areaParser = createParser<readonly string[]>({
  parse: (text) => (text === EVERYTHING ? [] : idsOf(text)),
  serialize: (ids) => (ids.length === 0 ? EVERYTHING : ids.join(',')),
  eq: same
});

const idsParser = createParser<readonly string[]>({
  parse: idsOf,
  serialize: (ids) => ids.join(','),
  eq: same
});

const itemsParser = parseAsArrayOf(parseAsStringLiteral(AUCTION_ITEM_ATOMS));
const itemParser = createParser<readonly AuctionItemAtom[]>({
  parse: (text) => {
    if (text === EVERYTHING) return [];
    const items = itemsParser.parse(text);
    // 모르는 이름만 적힌 주소다. 빈 목록으로 읽으면 모든 품목을 고른 것이 된다.
    return items === null || items.length === 0 ? null : [...new Set(items)];
  },
  serialize: (items) => (items.length === 0 ? EVERYTHING : itemsParser.serialize([...items])),
  eq: same
});

/** `true`·`false`만 읽는다. nuqs의 boolean은 다른 글자를 모두 `false`로 읽어 공고가 말없이 빠진다. */
const choiceParser = createParser<boolean>({
  parse: (text) => (text === 'true' ? true : text === 'false' ? false : null),
  serialize: String
});

const dayParser = createParser<string>({
  // 2월 30일처럼 꼴만 맞는 날은 다시 적어 보면 다른 날이 된다.
  parse: (text) => (DAY.test(text) && isRealDay(text) ? text : null),
  serialize: (day) => day
});

function isRealDay(text: string): boolean {
  const [year = 0, month = 0, day = 0] = text.split('-').map(Number);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const last = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  return day <= last;
}

const hourParser = createParser<number>({
  parse: (text) => (/^(?:\d|1\d|2[0-3])$/.test(text) ? Number(text) : null),
  serialize: String
});

export const noticeSearchParsers = {
  [BUSINESS_IDS_SEARCH_KEY]: businessIdsParser.withDefault([]),
  area: areaParser,
  /** 함께 켜진 시도 전체에서 뺀 것이다. */
  without: idsParser.withDefault([]),
  /** 참가제한지역을 모르는 공고도 함께 본다. */
  areaUnknown: parseAsBoolean.withDefault(false),
  item: itemParser,
  /** 품목이 적히지 않은 공고도 함께 볼지다. 적히지 않았으면 처음 거름에서만 함께 본다(`resolveItems`). */
  itemUnknown: choiceParser,
  day: dayParser,
  hour: hourParser,
  q: parseAsString.withDefault(''),
  fresh: parseAsBoolean.withDefault(false),
  rebid: parseAsBoolean.withDefault(false),
  floor: parseAsStringLiteral(['90', '88'] as const)
};

/** 주소가 담은 거름이다. 사업장은 거름이 아니라 누구의 값을 보느냐다. */
export interface NoticeSearch {
  readonly area: readonly string[] | null;
  readonly without: readonly string[];
  readonly areaUnknown: boolean;
  /** null은 고른 적이 없음(최근 넣은 품목), 빈 목록은 모든 품목이다. */
  readonly item: readonly AuctionItemAtom[] | null;
  readonly itemUnknown: boolean | null;
  readonly day: string | null;
  readonly hour: number | null;
  readonly q: string;
  readonly fresh: boolean;
  readonly rebid: boolean;
  readonly floor: '90' | '88' | null;
}

/** `초기화`가 돌아갈 자리다. 처음 상태(최근 넣은 지역과 품목)로 돌아간다. */
export const NO_CONDITIONS: NoticeSearch = {
  area: null,
  without: [],
  areaUnknown: false,
  item: null,
  itemUnknown: null,
  day: null,
  hour: null,
  q: '',
  fresh: false,
  rebid: false,
  floor: null
};

/** 처음부터 켜진 최근 넣은 지역과 품목까지 모두 푼 전국 목록이다. */
export const EVERY_NOTICE: NoticeSearch = { ...NO_CONDITIONS, area: [], item: [] };

/** 날 없이 시각만 적힌 주소에서는 시각을 버린다. 어느 날의 시각인지 모른다. */
export function withoutLooseHour(search: NoticeSearch): NoticeSearch {
  return search.day === null && search.hour !== null ? { ...search, hour: null } : search;
}

export function hasConditions(search: NoticeSearch): boolean {
  return (
    search.area !== null ||
    search.without.length > 0 ||
    search.areaUnknown ||
    search.item !== null ||
    search.itemUnknown !== null ||
    search.day !== null ||
    search.q.trim() !== '' ||
    search.fresh ||
    search.rebid ||
    search.floor !== null
  );
}
