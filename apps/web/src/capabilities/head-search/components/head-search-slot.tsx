/**
 * @module 책임: 위 머리의 찾기 자리 문(`search`)을 서버 셸에서 부를 수 있는 함수로 내준다 — 셸이 넘긴 메뉴 묶음을 받아 client 찾기 칸을 그린다.
 */
import type { HeadSearchMenuGroup } from '../utils/search-options';
import { HeadSearch } from './head-search';

export function renderHeadSearch(menu: readonly HeadSearchMenuGroup[]) {
  return <HeadSearch menuGroups={menu} />;
}
