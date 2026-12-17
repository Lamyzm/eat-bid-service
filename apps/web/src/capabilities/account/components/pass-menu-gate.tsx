/**
 * @module 책임: 이용권이 없는 계정이면 위 머리 메뉴 넷 대신 `내 계정` 하나를 그린다(ADR 0089 사용자 결정 F, 10-next-batch §10.2). 메뉴 모양은
 * shell이, 이용권 판정은 세션·준비 상태를 읽는 이 문이 소유한다.
 */
import { connection } from 'next/server';
import { Suspense } from 'react';

import { readOnlyAccountDoor } from '../utils/pass-door.server';

interface PassMenuGateProps {
  readonly full: React.ReactNode;
  readonly accountOnly: React.ReactNode;
}

async function PassMenu({ full, accountOnly }: PassMenuGateProps) {
  // 계정 자리와 같은 이유로 요청 시점을 먼저 알린다(account-hub-slot.tsx). 두 조회 모두 요청 범위 memo다.
  await connection();
  return (await readOnlyAccountDoor()) ? accountOnly : full;
}

/**
 * 판정을 기다리는 동안은 메뉴 넷이다. 고객 대부분은 이용권이 있어 그 편이 흔들림이 적고, 문이 닫힌 계정도 업무 게이트가 주소를 먼저
 * 내 계정으로 돌린다.
 */
export function PassMenuGate(props: PassMenuGateProps) {
  return (
    <Suspense fallback={props.full}>
      <PassMenu {...props} />
    </Suspense>
  );
}
