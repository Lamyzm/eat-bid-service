/** @module 책임: layout이 넘기는 계정 슬롯을 서버가 읽은 세션과 함께 조립해 브라우저가 같은 답을 다시 묻지 않게 한다. */
import { connection } from 'next/server';
import { Suspense } from 'react';

import { getCurrentSessionFromServer, getMyReadinessFromServer } from '@/api/account/server';
import { Button } from '@/shared/ui/button';

import { AccountHub } from './account-hub';
import { ACCOUNT_TRIGGER, AccountSlotFace } from './account-slot-face';

/**
 * 대기 자리는 세션을 읽지 않는다. 여기에 조회하는 컴포넌트를 두면 streaming 중에 그것이 먼저 붙어,
 * 서버가 이미 읽은 답이 도착하기 전에 브라우저가 같은 조회를 한 번 더 보낸다.
 */
function AccountSlotPending() {
  return (
    <Button variant='ghost' className={ACCOUNT_TRIGGER} disabled>
      <AccountSlotFace label='내 계정' />
    </Button>
  );
}

async function ServerSessionAccountHub() {
  // 세션을 읽기 전에 요청에 닿았음을 먼저 알린다. 전송 계약이 fetch보다 origin 해석을 앞세우므로
  // (request-contract.ts의 requestTarget) prerender에서는 API_URL이 없어 suspend가 아니라 throw가 되고
  // 빌드가 그 자리에서 멈춘다(2026-09-10 /login, EAT-163). 같은 파일의 /login loader는 searchParams를
  // 먼저 await해 이 역할을 대신하므로 통과했다. 이 한 줄이 ADR 0028 2항의 격리를 유지한 채 그 차이를 메운다.
  await connection();
  const read = await getCurrentSessionFromServer();
  // 인증 의존성이 없는 배포는 넘길 답이 없다. 그 사실은 브라우저의 같은 조회가 실패 상태로 말한다.
  const session = read.kind === 'session' ? read.response : undefined;
  // 업무 화면의 문과 내 계정이 같은 요청에서 이미 읽는 답이라(요청 범위 memo) 여기서 조회가 늘지 않는다. 못 읽었으면 점이 없을 뿐이다.
  const readiness = session?.state === 'active' ? await getMyReadinessFromServer() : undefined;
  return (
    <AccountHub
      initialSession={session}
      initialReadiness={readiness?.kind === 'readiness' ? readiness.response : undefined}
    />
  );
}

/**
 * 세션을 읽는 자리를 Suspense 안에 가두어 shell과 page의 static 부분을 dynamic 경계로 끌어들이지
 * 않는다(ADR 0028 2항). 같은 요청의 다른 자리(업무 게이트, 설정 loader)가 이미 읽었으면
 * `getCurrentSessionFromServer`의 요청 범위 memo가 그 답을 그대로 돌려준다.
 */
export function AccountHubSlot() {
  return (
    <Suspense fallback={<AccountSlotPending />}>
      <ServerSessionAccountHub />
    </Suspense>
  );
}
