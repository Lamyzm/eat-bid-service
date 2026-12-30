/** @module 책임: 펼친 사업장 칸 — 왼쪽 `사업장 추가`, 오른쪽 등록한 사업장 표 — 을 잇는다. */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { useBusinessRows } from '../hooks/use-business-rows';
import type { LinkedNumber } from '../hooks/use-linked-number';
import { doneText, type AnnounceChange, type BusinessChange } from '../utils/business-change';
import { ApplicationLink } from './application-link';
import { BusinessSheet } from './business-sheet';
import { RegisterForm } from './register-form';

interface BusinessFullProps {
  readonly linked: LinkedNumber;
  readonly change: BusinessChange | null;
  readonly announce: AnnounceChange;
}

export default function BusinessFull({ linked, change, announce }: BusinessFullProps) {
  return (
    <TileFull>
      <TileSide>
        <RegisterForm key={linked.turn} initialNumber={linked.number} announce={announce} />
        <p role='status' className='text-label font-semibold text-brand-strong'>
          {change?.kind === 'registered' ? doneText(change) : null}
        </p>
        {change?.kind === 'registered' ? <ApplicationLink /> : null}
      </TileSide>
      <RegisteredBusinesses change={change} announce={announce} />
    </TileFull>
  );
}

function RegisteredBusinesses({ change, announce }: Omit<BusinessFullProps, 'linked'>) {
  const state = useBusinessRows();
  switch (state.kind) {
    case 'pending':
      return (
        <TileSheet title='등록한 사업장'>
          <Skeleton className='h-60 w-full' />
        </TileSheet>
      );
    case 'failed':
      return (
        <TileSheet title='등록한 사업장'>
          <ReadFailure subject='사업장' onRetry={state.retry} />
        </TileSheet>
      );
    case 'ready':
      return <BusinessSheet board={state.value} change={change} announce={announce} />;
  }
}
