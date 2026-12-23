/**
 * @module 책임: 모든 화면 묶음이 쓰는 application chrome의 위 머리에 계정 자리·운영자 메뉴 자리·찾기 칸을 한 번에 붙인다. 화면 묶음 layout마다 따로
 * 붙이면 한쪽을 빠뜨리는 순간 그 화면에서 계정 자리가 사라진다(EAT-338).
 */
import type { HeadSearchMenuGroup } from '@/capabilities/head-search';
import { ApplicationShell } from '@/shell/layout/application-shell';

import { AccountHubSlot } from './account-hub-slot';
import { HeadSearchGate } from './components/head-search-gate';
import { OperatorGate } from './components/operator-gate';

/** 렌더마다 새 함수를 만들지 않도록 모듈에 한 번 둔다. */
function gateOperatorMenu(menu: React.ReactNode) {
  return <OperatorGate>{menu}</OperatorGate>;
}

function gateSearch(menu: readonly HeadSearchMenuGroup[], operator: HeadSearchMenuGroup) {
  return <HeadSearchGate menu={menu} operator={operator} />;
}

interface AccountShellProps {
  readonly children: React.ReactNode;
  /** 로고가 여는 곳이다. 로그인하지 않은 사람이 보는 화면은 랜딩을 넘긴다 — 대시보드로 보내면 게이트가 다시 로그인 화면으로 돌린다. */
  readonly brandTo?: React.ComponentProps<typeof ApplicationShell>['brandTo'];
}

/** 세션을 읽는 계정 자리는 자기 Suspense 안에 있어 shell의 static 부분을 dynamic 경계로 끌어들이지 않는다(ADR 0028 2항). */
export function AccountShell({ children, brandTo }: AccountShellProps) {
  return (
    <ApplicationShell
      brandTo={brandTo}
      account={<AccountHubSlot />}
      operatorGate={gateOperatorMenu}
      search={gateSearch}
    >
      {children}
    </ApplicationShell>
  );
}
