/** @module 책임: 업체 장부를 읽는 동안 같은 머리 아래에 표의 머리 줄, 처음 보이는 줄, 더 보기 자리를 잡는 뼈대를 그린다(#1735). */
import { Skeleton } from '@/shared/ui/skeleton';

import { LedgerFrame } from './ledger-frame';

/** 표가 처음 보이는 줄 수와 같다. */
const LINES = 12;

export function LedgerSkeleton({ supplierPartyId }: { readonly supplierPartyId: string | null }) {
  return (
    <LedgerFrame supplierPartyId={supplierPartyId}>
      <div aria-hidden>
        <div className='flex h-10 items-center border-b border-line px-3.5'>
          <Skeleton className='h-3 w-40' />
        </div>
        {Array.from({ length: LINES }, (_, index) => (
          <div
            key={index}
            className='flex h-15 items-center gap-4 border-b border-line px-3.5 @max-2xl/ledger:h-21'
          >
            <div className='grid min-w-0 flex-1 gap-2'>
              <Skeleton className='h-4 w-2/5' />
              <Skeleton className='h-3 w-4/5' />
            </div>
            <Skeleton className='h-4 w-14' />
            <Skeleton className='h-4 w-14' />
          </div>
        ))}
        <div className='h-13' />
      </div>
    </LedgerFrame>
  );
}
