/**
 * @module 책임: 세션이 운영자라고 답할 때만 받은 조각(위 머리의 `운영` 메뉴)을 그린다. 메뉴의 모양은 shell이, 운영자인지의 판정은 세션을
 * 읽는 이 문이 소유한다.
 */
import { connection } from 'next/server';
import { Suspense } from 'react';

import { getCurrentSessionFromServer } from '@/api/account/server';

/** 세션을 못 읽었거나 옛 server라 표시가 없으면 그리지 않는다. 늦게 나타나는 편이 잘못 보이는 것보다 낫다. */
async function OperatorOnly({ children }: { readonly children: React.ReactNode }) {
  // 계정 자리와 같은 이유로 요청 시점을 먼저 알린다(account-hub-slot.tsx). 요청 범위 memo라 세션 조회는 렌더 한 번에 한 번이다.
  await connection();
  const read = await getCurrentSessionFromServer();
  const operator =
    read.kind === 'session' && read.response.state === 'active' && read.response.operator === true;
  return operator ? children : null;
}

/** 세션을 읽는 자리를 Suspense 안에 가두어 위 머리의 static 부분을 dynamic 경계로 끌어들이지 않는다(ADR 0028 2항). */
export function OperatorGate({ children }: { readonly children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <OperatorOnly>{children}</OperatorOnly>
    </Suspense>
  );
}
