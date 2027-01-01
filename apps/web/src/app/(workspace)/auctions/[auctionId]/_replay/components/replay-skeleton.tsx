/** @module 책임: 접은 `최근 1년` 칸을 읽는 동안의 뼈대 — 이름을 단 두 숫자, 기준 한 줄, 막대가 설 자리 — 를 받은 뒤와 같은 자리에 그린다. */
import { WinFactsSkeleton } from '@/entities/value-method/components/win-facts';
import { TileFigure } from '@/shared/ui/expand-board/tile-face';
import { Skeleton } from '@/shared/ui/skeleton';

import { REPLAY_NAME } from '../utils/tile';

export function ReplayFaceSkeleton() {
  return (
    <div data-slot='year-face'>
      <div data-slot='year-head'>
        <WinFactsSkeleton replayName={REPLAY_NAME} />
        <div data-slot='tile-caption'>
          <Skeleton className='h-4 w-40 max-w-full bg-tile-line' />
        </div>
      </div>
      <TileFigure>
        <Skeleton className='mt-2 min-h-0 w-full flex-1 bg-tile-line/60' />
      </TileFigure>
    </div>
  );
}
