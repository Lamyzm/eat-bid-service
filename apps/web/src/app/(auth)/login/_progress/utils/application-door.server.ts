/** @module 책임: 이 요청의 세션과 준비 상태(요청 범위 memo)를 읽어 이용권을 기다리는 중인지 답한다. */
import 'server-only';

import { getCurrentSessionFromServer, getMyReadinessFromServer } from '@/api/account/server';

import { applicationDoor, type ApplicationDoor } from './application-door';

export async function readApplicationDoor(): Promise<ApplicationDoor> {
  const session = await getCurrentSessionFromServer();
  if (session.kind !== 'session') return { kind: 'elsewhere', route: '/login' };
  const readiness = session.response.state === 'active' ? await getMyReadinessFromServer() : null;
  return applicationDoor(session.response, readiness);
}
