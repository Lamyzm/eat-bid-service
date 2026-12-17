/**
 * @module 책임: 내 계정 화면들 위에 서는 탭 줄(사업장 …)을 판 왼쪽 선에 맞춰 그린다. 탭 목록과 순서는 nav-config가 소유한다.
 */
import { LinkNav } from './main-menu';
import { accountTabs } from './nav-config';

export function AccountTabs() {
  // 칩 바탕의 왼쪽 끝을 아래 판의 왼쪽 선에 맞춘다. 글자를 제목에 맞추려고 바탕을 밖으로 빼면 판보다 10px 튀어나온다(#1065 총괄 지적).
  return <LinkNav label='내 계정' items={accountTabs} variant='tab' />;
}
