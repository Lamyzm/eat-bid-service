/**
 * @module 책임: 내 계정 화면들 위에 서는 탭 줄(사업장 …)을 그린다. 탭 목록과 순서는 nav-config가 소유한다.
 */
import { LinkNav } from './main-menu';
import { accountTabs } from './nav-config';

export function AccountTabs() {
  return <LinkNav label='내 계정' items={accountTabs} variant='tab' className='-ms-2.5' />;
}
