/**
 * @module 책임: 칸에 친 글과 서버 찾기 상태로 판 한 장(위 안내 한 줄·묶음·놓는 꼴·상태 한 줄)을 정한다(#997 안 2: 빈 칸·한 글자·두 글자 이상).
 * 업체 화면이 열렸으면(#1005) 칸 이름과 안내 글에 업체를 더한다.
 */
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';
import { customerStateCopy } from '@eatbid/state-words';

import {
  allMenuGroups,
  businessGroup,
  matchMenus,
  resultGroups,
  TYPED_MENU_LIMIT,
  type HeadSearchBusiness,
  type HeadSearchMenuGroup,
  type SearchGroup
} from './search-options';

/** 서버 찾기 상태다. 두 글자 아래는 서버를 부르지 않는다(`short`). */
export type HeadSearchState =
  | { readonly kind: 'short' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'found'; readonly response: HeadSearchV1Response; readonly stale: boolean };

export interface PanelView {
  /** 묶음 위 안내 한 줄이다. */
  readonly hint: string | null;
  readonly groups: readonly SearchGroup[];
  /** 빈 칸은 메뉴 묶음을 칸으로 나란히(`grid`), 친 글이 있으면 한 줄로 내린다(`list`). */
  readonly layout: 'grid' | 'list';
  /** 묶음 아래 상태 한 줄이다. 화면 낭독기에 읽히도록 판이 `status` 자리에 둔다. */
  readonly status: string | null;
}

/** 칸의 이름이자 빈 칸 안내 글이다. 업체는 업체 화면 플래그가 켜졌을 때만 더한다(#1005, ADR 0099 결정 7). */
export const SEARCH_PLACEHOLDER = '메뉴·학교·지역 찾기';
export const SEARCH_PLACEHOLDER_WITH_FIRMS = '메뉴·학교·업체·지역 찾기';

export const EMPTY_HINT = '학교·지역 이름이나 공고번호를 넣으면 바로 찾아요.';
export const EMPTY_HINT_WITH_FIRMS = '학교·업체·지역 이름이나 공고번호를 넣으면 바로 찾아요.';
export const ONE_CHAR_HINT = '두 글자부터 학교·지역·공고번호를 찾아요.';
export const ONE_CHAR_HINT_WITH_FIRMS = '두 글자부터 학교·업체·지역·공고번호를 찾아요.';

export function searchPlaceholder(firms: boolean): string {
  return firms ? SEARCH_PLACEHOLDER_WITH_FIRMS : SEARCH_PLACEHOLDER;
}
export const SEARCHING_STATUS = '찾는 중이에요.';
export const FAILED_STATUS = customerStateCopy('cell.read-failed', { subject: '검색 결과' }).title;

export function noMatchStatus(text: string): string {
  return `‘${text.trim()}’ 검색 결과가 없어요.`;
}

export function panelView(
  text: string,
  menus: readonly HeadSearchMenuGroup[],
  search: HeadSearchState,
  businesses: readonly HeadSearchBusiness[] = [],
  businessChips?: number,
  pathname: string | null = null,
  firms = false
): PanelView {
  const typed = text.trim();
  if (typed === '')
    return {
      hint: firms ? EMPTY_HINT_WITH_FIRMS : EMPTY_HINT,
      groups: [
        ...allMenuGroups(menus, pathname),
        ...[businessGroup(businesses, businessChips)].filter((group) => group !== null)
      ],
      layout: 'grid',
      status: null
    };
  if (search.kind === 'short') {
    const menu = matchMenus(menus, typed);
    return {
      hint: firms ? ONE_CHAR_HINT_WITH_FIRMS : ONE_CHAR_HINT,
      groups: menu === null ? [] : [menu],
      layout: 'list',
      status: null
    };
  }
  const menu = matchMenus(menus, typed, TYPED_MENU_LIMIT);
  const menuGroups = menu === null ? [] : [menu];
  if (search.kind === 'searching')
    return { hint: null, groups: menuGroups, layout: 'list', status: SEARCHING_STATUS };
  if (search.kind === 'failed')
    return { hint: null, groups: menuGroups, layout: 'list', status: FAILED_STATUS };
  // 앞 검색어의 결과는 자리를 지키되 고를 수 없게 흐린다. 판 높이가 글자마다 흔들리지 않고, Enter가 앞 결과로 데려가지 않는다.
  const results = resultGroups(search.response, typed).map((group) =>
    search.stale
      ? { ...group, items: group.items.map((item) => ({ ...item, disabled: true })) }
      : group
  );
  const groups = [...menuGroups, ...results];
  if (search.stale) return { hint: null, groups, layout: 'list', status: SEARCHING_STATUS };
  return {
    hint: null,
    groups,
    layout: 'list',
    status: groups.length === 0 ? noMatchStatus(typed) : null
  };
}
