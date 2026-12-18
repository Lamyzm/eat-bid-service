/**
 * @module 책임: 모든 화면 묶음이 쓰는 application chrome의 위 머리에 계정 자리·메뉴 문(이용권)·운영자 메뉴 자리·찾기 칸을 한 번에 붙인다. 화면 묶음 layout마다 따로
 * 붙이면 한쪽을 빠뜨리는 순간 그 화면에서 계정 자리가 사라진다(EAT-338).
 */
import type { HeadSearchMenuGroup } from '@/capabilities/head-search';
import { ApplicationShell } from '@/shell/layout/application-shell';

import { AccountHubSlot } from './account-hub-slot';
import { HeadSearchGate } from './components/head-search-gate';
import { OperatorGate } from './components/operator-gate';
import { PassMenuGate } from './components/pass-menu-gate';

/** 렌더마다 새 함수를 만들지 않도록 모듈에 한 번 둔다. */
function gateOperatorMenu(menu: React.ReactNode) {
  return <OperatorGate>{menu}</OperatorGate>;
}

function gateMenu(full: React.ReactNode, accountOnly: React.ReactNode) {
  return <PassMenuGate full={full} accountOnly={accountOnly} />;
}

function gateSearch(menu: readonly HeadSearchMenuGroup[], operator: HeadSearchMenuGroup) {
  return <HeadSearchGate menu={menu} operator={operator} />;
}

/** 세션을 읽는 계정 자리는 자기 Suspense 안에 있어 shell의 static 부분을 dynamic 경계로 끌어들이지 않는다(ADR 0028 2항). */
export function AccountShell({ children }: { readonly children: React.ReactNode }) {
  return (
    <ApplicationShell
      account={<AccountHubSlot />}
      operatorGate={gateOperatorMenu}
      menuGate={gateMenu}
      search={gateSearch}
    >
      {children}
    </ApplicationShell>
  );
}
