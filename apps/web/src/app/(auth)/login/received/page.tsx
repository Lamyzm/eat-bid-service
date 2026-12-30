/** @module 책임: 이용 신청을 마치고 이용권을 기다리는 사람에게 신청이 어디까지 왔는지 보이고, 그 상태가 아니면 갈 곳으로 보낸다. */
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { constructMetadata } from '@/shell/site/metadata';

import { ApplicationSteps } from '../_progress/components/application-steps';
import { ReceivedPanel } from '../_progress/components/received-panel';
import { readApplicationDoor } from '../_progress/utils/application-door.server';
import { LoginShapes } from '../_components/login-shapes';
import { LoginStage } from '../_components/login-stage';
import { ReceivedScreenSkeleton } from './_components/received-screen-skeleton';

export const metadata = constructMetadata({ title: '이용 신청' });

async function ReceivedLoader() {
  // 주소 query를 읽지 않는 화면이라 이 줄이 없으면 빌드가 미리 그리면서 세션을 읽으려 한다. 빌드에는 쿠키도 API 주소도 없다.
  await connection();
  const door = await readApplicationDoor();
  if (door.kind === 'elsewhere') redirect(door.route);
  return (
    <LoginStage
      figure={
        <LoginShapes>
          <ApplicationSteps />
        </LoginShapes>
      }
    >
      <ReceivedPanel email={door.email} />
    </LoginStage>
  );
}

export default function ReceivedPage() {
  return (
    <Suspense fallback={<ReceivedScreenSkeleton />}>
      <ReceivedLoader />
    </Suspense>
  );
}
