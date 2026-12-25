/** @module 책임: 펼친 사업장 칸 — 왼쪽 `사업장 추가`, 오른쪽 등록한 사업장 표 — 을 잇는다. */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { useBusinessRows } from '../hooks/use-business-rows';
import { BusinessSheet } from './business-sheet';
import { RegisterForm } from './register-form';

interface BusinessFullProps {
  readonly linkedNumber: string;
  readonly notice: string | null;
  readonly onRegistered: (businessNumber: string) => void;
}

export default function BusinessFull({ linkedNumber, notice, onRegistered }: BusinessFullProps) {
  return (
    <TileFull>
      <TileSide>
        <RegisterForm key={linkedNumber} initialNumber={linkedNumber} onRegistered={onRegistered} />
        <p role='status' className='text-label font-semibold text-brand-strong'>
          {notice}
        </p>
      </TileSide>
      <RegisteredBusinesses />
    </TileFull>
  );
}

function RegisteredBusinesses() {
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
      return <BusinessSheet board={state.value} />;
  }
}
