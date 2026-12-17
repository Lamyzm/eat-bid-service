/**
 * @module 책임: 위 머리의 찾기 자리 문(`search`)을 서버 셸에서 부를 수 있는 함수로 내준다 — 받은 메뉴 묶음·사업장·업체 화면 플래그로 client
 * 찾기 칸을 그린다.
 */
import type { HeadSearchBusiness, HeadSearchMenuGroup } from '../utils/search-options';
import { HeadSearch } from './head-search';

export function renderHeadSearch(input: {
  readonly menu: readonly HeadSearchMenuGroup[];
  readonly businesses: readonly HeadSearchBusiness[];
  /** 업체 화면 플래그다(#1005). 켜졌을 때만 판에 업체 묶음이 선다. 서버가 요청 시점에 읽어 넘긴다. */
  readonly firms?: boolean;
}) {
  return (
    <HeadSearch
      menuGroups={input.menu}
      businesses={input.businesses}
      firms={input.firms ?? false}
    />
  );
}
