/**
 * @module 책임: 모든 화면 묶음이 쓰는 application chrome의 위 머리에 계정 자리와 운영자 메뉴 자리를 한 번에 붙인다. 화면 묶음 layout마다 따로
 * 붙이면 한쪽을 빠뜨리는 순간 그 화면에서 계정 자리가 사라진다(EAT-338).
 */
import { ApplicationShell } from '@/shell/layout/application-shell';

import { AccountHubSlot } from './account-hub-slot';
import { OperatorGate } from './components/operator-gate';

/** 렌더마다 새 함수를 만들지 않도록 모듈에 한 번 둔다. */
function gateOperatorMenu(menu: React.ReactNode) {
  return <OperatorGate>{menu}</OperatorGate>;
}

/** 세션을 읽는 계정 자리는 자기 Suspense 안에 있어 shell의 static 부분을 dynamic 경계로 끌어들이지 않는다(ADR 0028 2항). */
export function AccountShell({
  children,
  search
}: {
  readonly children: React.ReactNode;
  /** 머리 검색 자리다. 로그인·첫 설정 화면은 찾을 것이 없어 넣지 않고, 업무 화면 layout만 넣는다(#321). */
  readonly search?: React.ReactNode;
}) {
  return (
    <ApplicationShell account={<AccountHubSlot />} search={search} operatorGate={gateOperatorMenu}>
      {children}
    </ApplicationShell>
  );
}
