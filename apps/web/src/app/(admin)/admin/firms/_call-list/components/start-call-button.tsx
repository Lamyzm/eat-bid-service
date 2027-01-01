/** @module 책임: 지금 전화할 수 있는 업체에는 `전화하기`를, 내가 통화 중인 업체에는 그 통화로 돌아가는 링크를 그린다(#1693). */
'use client';

import Link from 'next/link';

import type { NextStep } from '@/app/(admin)/admin/firms/_call-firm/utils/call-standing';
import { buildFirmCallRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { FirmToAdd } from '../hooks/use-add-firm';
import { useStartCall } from '../hooks/use-start-call';
import { SeatTakenDialog } from './seat-taken-dialog';

interface StartCallButtonProps {
  readonly firm: FirmToAdd;
  readonly next: Extract<NextStep, { kind: 'ready' | 'resume' }>;
  readonly className?: string;
}

export function StartCallButton({ firm, next, className }: StartCallButtonProps) {
  const call = useStartCall();
  if (next.kind === 'resume') {
    return (
      <Link
        href={buildFirmCallRoute(firm.supplierPartyId, next.callId)}
        className={cn(buttonVariants(), className)}
      >
        통화 화면으로
      </Link>
    );
  }
  return (
    <>
      <LoadingButton
        loading={call.starting}
        onClick={() => void call.start(firm)}
        className={className}
      >
        전화하기
      </LoadingButton>
      <SeatTakenDialog
        purpose='call'
        taken={call.taken}
        sending={call.starting}
        onConfirm={call.startAnyway}
        onDismiss={call.dismiss}
      />
    </>
  );
}
