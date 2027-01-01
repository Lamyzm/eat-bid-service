/** @module 책임: 통화 대본 route에서 지금 대본을 서버에서 읽고, Suspense 안에서 대본 화면을 조립한다(#1693). */
import { customerStateCopy } from '@eatbid/state-words';
import { Suspense } from 'react';

import { getOperatorCallScriptFromServer } from '@/api/operator-calls/server';
import { EmptyState } from '@/shared/ui/empty-state';
import { constructMetadata } from '@/shell/site/metadata';

import { ScriptFrame } from './_components/script-frame';
import { ScriptScreen } from './_components/script-screen';
import { ScriptScreenSkeleton } from './_components/script-screen-skeleton';

export const metadata = constructMetadata({ title: '통화 대본' });

async function ScriptLoader() {
  const script = await getOperatorCallScriptFromServer();
  if (script.kind === 'forbidden') {
    return (
      <ScriptFrame titleId='call-script-title'>
        <EmptyState title={customerStateCopy('block.forbidden').title} />
      </ScriptFrame>
    );
  }
  return <ScriptScreen fromServer={script.current} />;
}

export default function CallScriptPage() {
  return (
    <Suspense fallback={<ScriptScreenSkeleton />}>
      <ScriptLoader />
    </Suspense>
  );
}
