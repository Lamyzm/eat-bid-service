/**
 * @module 책임: 위 머리의 찾기 자리 문(`search`)을 서버 셸에서 부를 수 있는 함수로 내준다 — 받은 메뉴 묶음·사업장으로 client 찾기 칸을 그린다.
 */
import type { HeadSearchBusiness, HeadSearchMenuGroup } from '../utils/search-options';
import { HeadSearch } from './head-search';

export function renderHeadSearch(input: {
  readonly menu: readonly HeadSearchMenuGroup[];
  readonly businesses: readonly HeadSearchBusiness[];
}) {
  return <HeadSearch menuGroups={input.menu} businesses={input.businesses} />;
}
