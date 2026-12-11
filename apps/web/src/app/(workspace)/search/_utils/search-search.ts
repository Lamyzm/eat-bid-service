/**
 * @module 책임: 검색 화면 주소의 검색 값(검색어·고른 탭)을 nuqs parser로 읽는다. 이름은 주소를 만드는 `routing/search`와 같다.
 */
import { parseAsString, parseAsStringLiteral } from 'nuqs/server';

export const SEARCH_KINDS = ['organization', 'area', 'auction'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const searchPageParsers = {
  q: parseAsString,
  kind: parseAsStringLiteral(SEARCH_KINDS)
};

export interface SearchPageSearch {
  readonly q: string | null;
  readonly kind: SearchKind | null;
}
