/** @module 책임: 위 머리의 `확장 설치` 자리를 서버가 같은 요청에서 이미 읽는 세션·준비 상태로 조립한다. 새 요청을 만들지 않는다. */
import { connection } from 'next/server';
import { Suspense } from 'react';

import { getCurrentSessionFromServer, getMyReadinessFromServer } from '@/api/account/server';

import { ExtensionEntry } from './extension-entry';

async function ServerExtensionEntry() {
  await connection();
  const read = await getCurrentSessionFromServer();
  if (read.kind !== 'session' || read.response.state !== 'active') return null;
  // 계정 자리와 업무 화면의 문이 읽는 것과 같은 요청 범위 memo다.
  const readiness = await getMyReadinessFromServer();
  return (
    <ExtensionEntry
      initialSession={read.response}
      initialReadiness={readiness.kind === 'readiness' ? readiness.response : undefined}
    />
  );
}

export function ExtensionEntrySlot() {
  return (
    <Suspense fallback={null}>
      <ServerExtensionEntry />
    </Suspense>
  );
}
