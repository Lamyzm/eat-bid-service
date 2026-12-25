/** @module 책임: 이용 신청을 마치고 이용권을 기다리는 사람에게 신청이 어디까지 왔는지 보이고, 그 상태가 아니면 갈 곳으로 보낸다. */
import { redirect } from 'next/navigation';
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
