/**
 * @module 책임: 이 요청의 계정이 `내 계정`만 여는지 세션·준비 상태 조회(요청 범위 memo)를 읽어 답한다. 준비 상태는 판정이 필요한 세션일 때만 묻는다.
 */
import 'server-only';

import { getCurrentSessionFromServer, getMyReadinessFromServer } from '@/api/account/server';

import { needsPassDoor, opensOnlyAccount, passMissing } from './pass-door';

/** 이 요청의 계정에 살아 있는 이용권이 없는가(운영자 포함). 세션·준비 상태 조회는 요청 범위 memo라 문 판정과 함께 한 번이다. */
export async function readPassMissing(): Promise<boolean> {
  const session = await getCurrentSessionFromServer();
  if (session.kind !== 'session' || session.response.state !== 'active') return false;
  return passMissing(session, await getMyReadinessFromServer());
}

export async function readOnlyAccountDoor(): Promise<boolean> {
  const session = await getCurrentSessionFromServer();
  if (!needsPassDoor(session)) return false;
  return opensOnlyAccount(session, await getMyReadinessFromServer());
}
