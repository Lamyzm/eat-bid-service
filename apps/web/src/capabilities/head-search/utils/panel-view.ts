/**
 * @module 책임: 칸에 친 글과 서버 찾기 상태로 판 한 장(위 안내 한 줄·묶음·놓는 꼴·상태 한 줄)을 정한다(#997 안 2: 빈 칸·한 글자·두 글자 이상).
 */
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';
import { customerStateCopy } from '@eatbid/state-words';

import {
  allMenuGroups,
  matchMenus,
  resultGroups,
  TYPED_MENU_LIMIT,
  type HeadSearchMenuGroup,
  type SearchGroup
} from './search-options';

/** 서버 찾기 상태다. 두 글자 아래는 서버를 부르지 않는다(`short`). */
export type HeadSearchState =
  | { readonly kind: 'short' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'found'; readonly response: HeadSearchV1Response };

export interface PanelView {
  /** 묶음 위 안내 한 줄이다. */
  readonly hint: string | null;
  readonly groups: readonly SearchGroup[];
  /** 빈 칸은 메뉴 묶음을 칸으로 나란히(`grid`), 친 글이 있으면 한 줄로 내린다(`list`). */
  readonly layout: 'grid' | 'list';
  /** 묶음 아래 상태 한 줄이다. 화면 낭독기에 읽히도록 판이 `status` 자리에 둔다. */
  readonly status: string | null;
}

export const EMPTY_HINT =
  '가고 싶은 곳을 고르세요. 학교·지역 이름이나 공고번호를 넣으면 바로 찾아요.';
export const ONE_CHAR_HINT = '두 글자부터 학교·지역·공고번호도 찾아요.';
export const SEARCHING_STATUS = '찾는 중이에요.';
export const FAILED_STATUS = customerStateCopy('cell.read-failed', { subject: '찾기 결과' }).title;

export function noMatchStatus(text: string): string {
  return `‘${text.trim()}’에 맞는 곳이 없어요.`;
}

export function panelView(
  text: string,
  menus: readonly HeadSearchMenuGroup[],
  search: HeadSearchState
): PanelView {
  const typed = text.trim();
  if (typed === '')
    return { hint: EMPTY_HINT, groups: allMenuGroups(menus), layout: 'grid', status: null };
  if (search.kind === 'short') {
    const menu = matchMenus(menus, typed);
    return {
      hint: ONE_CHAR_HINT,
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
  const groups = [...menuGroups, ...resultGroups(search.response)];
  return {
    hint: null,
    groups,
    layout: 'list',
    status: groups.length === 0 ? noMatchStatus(typed) : null
  };
}
