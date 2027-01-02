/** @module 책임: 투찰 기록 링크가 언제까지 열리는지와, 만들 수 없는 까닭을 적고 링크를 끄게 한다(#1737). */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useState } from 'react';

import { useReplacementFocus } from '@/app/(admin)/admin/firms/_hooks/use-replacement-focus';
import { dateText } from '@/shared/lib/kst-text';
import { stateActionLabel } from '@/shared/lib/state-action';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { useLinkOff } from '../hooks/use-link-off';
import type { RecordLinkState } from '../hooks/use-record-link';
import { LinkOffConfirm } from './link-off-confirm';

const READ_FAILED = customerStateCopy('cell.read-failed', { subject: '링크' }).title;
const RETRY = stateActionLabel('cell.read-failed', 'retry');

interface LinkStandingProps {
  readonly supplierPartyId: string;
  readonly state: RecordLinkState;
}

export function LinkStanding({ supplierPartyId, state }: LinkStandingProps) {
  switch (state.kind) {
    case 'reading':
      return <Skeleton className='h-5 w-3/5' />;
    case 'failed':
      return (
        <>
          <p role='alert'>{READ_FAILED}</p>
          <LoadingButton
            variant='ghost'
            size='sm'
            className='-me-4'
            loading={state.retrying}
            onClick={state.retry}
          >
            {RETRY}
          </LoadingButton>
        </>
      );
    case 'no-record':
      return <p>지난달까지 1년 동안 개찰 결과에 나온 공고가 없어서 보낼 투찰 기록이 없어요.</p>;
    case 'ready':
      return (
        <LinkTerm
          supplierPartyId={supplierPartyId}
          opensThrough={state.link?.opensThroughKst ?? null}
        />
      );
  }
}

function LinkTerm({
  supplierPartyId,
  opensThrough
}: {
  readonly supplierPartyId: string;
  /** 기록이 열리는 마지막 날이다. 열려 있는 링크가 없으면 null이다. */
  readonly opensThrough: string | null;
}) {
  const off = useLinkOff(supplierPartyId);
  const [asking, setAsking] = useState(false);
  const focus = useReplacementFocus(opensThrough === null ? 'none' : 'open');
  return (
    <>
      <p ref={focus.replacement} tabIndex={-1} className='outline-none tabular-nums'>
        {opensThrough === null
          ? '투찰 기록 링크는 글을 복사할 때 만들어요.'
          : `투찰 기록은 ${dateText(opensThrough)}까지 열려요.`}
      </p>
      {opensThrough === null ? null : (
        <Button variant='ghost' size='sm' className='-me-4' onClick={() => setAsking(true)}>
          링크 끄기
        </Button>
      )}
      <LinkOffConfirm
        open={asking}
        off={off}
        onOff={() => {
          focus.expectChange();
          off.mutate(undefined, {
            onSuccess: () => setAsking(false),
            onError: focus.forgetChange
          });
        }}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
