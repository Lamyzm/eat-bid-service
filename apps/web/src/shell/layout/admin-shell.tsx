/**
 * @module 책임: 운영 화면 묶음의 틀(왼쪽 메뉴·위 머리·본문)과 운영 메뉴로 채운 명령 palette를 조립한다. 배치는 shadcn-admin
 * (MIT, satnaing/shadcn-admin)의 authenticated layout을 Next 라우트 그룹으로 옮긴 것이고, 색·글자·반경은 업무 화면과 같은 토큰이다(#475).
 */
import CommandPalette from './command-palette/command-palette';
import { AdminFrame } from './admin-frame';
import { LeaveGuardProvider } from './leave-guard';
import { adminNavGroups } from './nav-config';
import './workspace-layout.css';

interface AdminShellProps {
  readonly children: React.ReactNode;
  /** 세션을 읽는 계정 자리다. shell은 endpoint를 읽지 않으므로 상위 layout이 넣는다(ADR 0023). */
  readonly account?: React.ReactNode;
}

/**
 * 업무 틀(`ApplicationShell`)과 따로 둔다. 운영자는 혼자 쓰는 넓은 화면에서 표와 메뉴를 오래 오가므로 왼쪽 메뉴가 맞고, 사장님 화면의
 * 위 머리 메뉴는 바꾸지 않는다. 화면 틀의 폭과 가운데 정렬은 업무 틀과 같은 `workspace-layout.css` 한 곳이 정한다 — 틀이 왼쪽
 * 메뉴를 뺀 본문 칸 안에서 가운데에 선다.
 */
export function AdminShell({ children, account }: AdminShellProps) {
  return (
    <LeaveGuardProvider>
      <CommandPalette groups={adminNavGroups}>
        <AdminFrame account={account}>{children}</AdminFrame>
      </CommandPalette>
    </LeaveGuardProvider>
  );
}
