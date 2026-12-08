/** @module 책임: 심화 분석을 처음 여는 동안 실제 화면과 같은 자리(고르개·투찰률 판·업체 표)를 같은 순서로 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { AnalysisFrame } from './analysis-frame';

export function AnalysisScreenSkeleton() {
  return (
    <AnalysisFrame>
      <Skeleton aria-hidden className='h-11 w-96' />
      <div aria-hidden className='grid gap-5 rounded-panel bg-card px-7 py-6'>
        <Skeleton className='h-8 w-56' />
        <div className='grid grid-cols-4 gap-4'>
          <Skeleton className='h-16 w-full' />
          <Skeleton className='h-16 w-full' />
          <Skeleton className='h-16 w-full' />
          <Skeleton className='h-16 w-full' />
        </div>
        <Skeleton className='h-80 w-full' />
      </div>
      <Skeleton aria-hidden className='h-64 w-full rounded-panel' />
    </AnalysisFrame>
  );
}
