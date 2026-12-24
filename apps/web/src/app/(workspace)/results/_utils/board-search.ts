/**
 * @module 책임: 결과 펼침판 주소가 갖는 화면 상태 — 기간 `m`, 사업장 `biz`, 값 방식 `v`, 견준 결과 `c`, 넣은 공고의 칩 `f`와 찾기 `q`, 보는 꼴 `s` — 의 이름과 읽는 법을
 * 소유한다. 열린 칸(`open`)은 펼침판 부품이 스스로 읽고 쓴다.
 */
import { VALUE_METHODS } from '@eatbid/contracts/api/v1/me';
import { createParser, parseAsString, parseAsStringLiteral } from 'nuqs/server';

import { BUSINESS_IDS_SEARCH_KEY, businessIdsParser } from '@/shared/lib/business-ids-search';

import { parsePeriod, periodText } from './period';
import { JUDGED, UNJUDGED } from './results';

const periodParser = createParser({
  parse: parsePeriod,
  serialize: periodText,
  eq: (left, right) => periodText(left) === periodText(right)
});

/** `넣은 공고`를 거르는 칩이다. 내 값으로 정해지지 않는 갈래(`UNJUDGED`)의 칩은 그런 공고가 있을 때만 보이므로, 건수를 받은 뒤 나타나도 앞 칩이 밀리지 않게 맨 뒤에 둔다. */
export const LIST_FILTERS = ['all', ...JUDGED, 'differs', ...UNJUDGED] as const;

/** `eatbid 값이었다면 낙찰`에서 결과가 달라진 공고를 거르는 칩이다. */
export const COMPARES = ['replay-only', 'mine-only', 'both'] as const;

export const boardSearchParsers = {
  /** `2026-11`, `2026`, `all`이다. 없으면 넣은 공고가 있는 가장 최근 달이다. */
  m: periodParser,
  /** 비면 계정의 모든 사업장이다. */
  [BUSINESS_IDS_SEARCH_KEY]: businessIdsParser.withDefault([]),
  /** 견줘 볼 값 방식이다. 투찰에 쓸 방식을 고르는 값이 아니다. */
  v: parseAsStringLiteral(VALUE_METHODS).withDefault('selected'),
  /** `eatbid 값이었다면 낙찰`에서 고른 칩이다. 없으면 공고가 있는 첫 칩을 연다. */
  c: parseAsStringLiteral(COMPARES),
  /** `넣은 공고`의 칩이다. */
  f: parseAsStringLiteral(LIST_FILTERS).withDefault('all'),
  /** `넣은 공고`에서 찾는 학교 이름이다. */
  q: parseAsString.withDefault(''),
  /** `넣은 공고`를 목록으로 볼지 점 그림으로 볼지다. */
  s: parseAsStringLiteral(['list', 'dots']).withDefault('list')
};
