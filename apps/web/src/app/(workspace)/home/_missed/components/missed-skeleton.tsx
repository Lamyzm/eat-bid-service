/** @module 책임: 접은 칸을 읽는 동안의 뼈대 — 이름을 단 두 숫자, 설명 한 줄, 곡선이 설 자리 — 를 받은 뒤와 같은 자리에 그린다. */
import { WinFactsSkeleton } from '@/entities/value-method/components/win-facts';
import { TileFigure } from '@/shared/ui/expand-board/tile-face';
import { Skeleton } from '@/shared/ui/skeleton';

export function MissedFaceSkeleton() {
  return (
    <>
      <WinFactsSkeleton />
      <div data-slot='tile-caption'>
        <Skeleton className='h-4 w-60 max-w-full bg-tile-line' />
      </div>
      <TileFigure>
        <Skeleton className='mt-2 mb-6 min-h-0 w-full flex-1 bg-tile-line/60' />
      </TileFigure>
    </>
  );
}
