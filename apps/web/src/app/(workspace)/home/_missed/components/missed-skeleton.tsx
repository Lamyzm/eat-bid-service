/** @module 책임: 접은 칸을 읽는 동안의 뼈대 — 이름을 단 두 숫자, 설명 한 줄, 흰 판의 묶음 단추와 공고 줄 — 를 받은 뒤와 같은 자리에 그린다. */
import { LegendMark, TileFacts, TileSplit } from '@/shared/ui/expand-board/tile-face';
import { Skeleton } from '@/shared/ui/skeleton';

import { CompareListSkeleton } from './compare-list-skeleton';

export function MissedFaceSkeleton() {
  return (
    <TileSplit
      sheet={
        <>
          <div data-slot='compare-tabs' className='flex-none'>
            <Skeleton className='h-9 w-3/5' />
          </div>
          <CompareListSkeleton />
        </>
      }
    >
      <TileFacts
        facts={[
          {
            key: 'mine',
            name: <LegendMark className='bg-tile-won'>내 낙찰</LegendMark>,
            value: <CountSkeleton />
          },
          {
            key: 'eatbid',
            name: <LegendMark className='bg-tile-mark'>eatbid 값</LegendMark>,
            value: <CountSkeleton />
          }
        ]}
      />
      <div data-slot='tile-caption'>
        <Skeleton className='h-4 w-1/2 bg-tile-line' />
      </div>
    </TileSplit>
  );
}

function CountSkeleton() {
  return (
    <div className='flex h-lh items-center'>
      <Skeleton className='h-[0.8em] w-20 bg-tile-line' />
    </div>
  );
}
