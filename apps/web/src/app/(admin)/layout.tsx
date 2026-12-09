/**
 * @module 책임: 세션이 운영자라고 답할 때만 운영 틀(왼쪽 메뉴·위 머리·계정 자리)과 화면을 그린다. 아니면 운영 화면이 있다는 사실도
 * 보이지 않게 404를 그린다(admin-area §4). 틀째 판정 안에 두어 운영자가 아닌 사람에게 운영 메뉴가 그려지지 않는다(#475).
 */
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { getCurrentSessionFromServer } from '@/api/account/server';
import { AccountHubSlot } from '@/capabilities/account/server';
import { RETURN_PATH_HEADER, loginRouteWithReturn } from '@/shell/auth/return-path';
import { AdminShell } from '@/shell/layout/admin-shell';

/**
 * 판정이 화면을 감싼다. 업무 화면 게이트처럼 자식과 나란히 세우면 자식 loader가 판정보다 먼저 운영 조회를 보낸다 — 데이터는 서버가
 * 403으로 막지만, 운영자가 아닌 사람의 요청이 운영 API에 닿지 않게 판정이 끝난 뒤에만 자식을 그린다. 권한의 권위는 여전히 서버
 * `OperatorGuard`다. 쿠키가 없는 요청은 proxy가 먼저 로그인으로 돌려보내고, 쿠키는 있는데 세션이 풀린 요청은 여기서 로그인으로
 * 보낸다 — 운영자도 세션이 끝나면 404를 보게 되면 다시 들어올 길을 잃는다.
 */
async function OperatorGate({ children }: { readonly children: React.ReactNode }) {
  const requested = (await headers()).get(RETURN_PATH_HEADER);
  const read = await getCurrentSessionFromServer();
  if (read.kind === 'auth-unavailable' || read.response.state === 'unauthenticated') {
    redirect(loginRouteWithReturn(requested));
  }
  const operator =
    read.kind === 'session' && read.response.state === 'active' && read.response.operator === true;
  if (!operator) notFound();
  return <AdminShell account={<AccountHubSlot />}>{children}</AdminShell>;
}

export default function AdminLayout({ children }: { readonly children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <OperatorGate>{children}</OperatorGate>
    </Suspense>
  );
}
