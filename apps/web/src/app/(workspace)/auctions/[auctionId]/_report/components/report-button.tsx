/** @module 책임: `보고서 내려받기` 단추를 그리고, 누르면 보고서를 만들어 인쇄 창을 연다. 만드는 코드는 누를 때 받는다. */
'use client';

import { lazy, Suspense, useState } from 'react';

import { LoadingButton } from '@/shared/ui/loading-button';

import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';

const ReportPrint = lazy(() => import('./report-print'));

export function ReportButton() {
  const outcome = useOutcome();
  const [printing, setPrinting] = useState(false);
  if (outcome.kind !== 'ready') return null;
  return (
    <>
      <LoadingButton
        variant='neutral'
        size='md'
        className='mt-4 w-full'
        loading={printing}
        loadingLabel='보고서를 만드는 중'
        onClick={() => setPrinting(true)}
      >
        보고서 내려받기
      </LoadingButton>
      {printing ? (
        <Suspense fallback={null}>
          <ReportPrint outcome={outcome.value} onDone={() => setPrinting(false)} />
        </Suspense>
      ) : null}
    </>
  );
}
