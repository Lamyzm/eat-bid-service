/** @module 책임: 칸 내용을 읽는 동안의 뼈대를 기본 모습(숫자 한 줄·설명 한 줄)과 펼친 모습(왼쪽 설명·오른쪽 자료 판)에서 같은 자리에 그린다. */
import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/skeleton';

import type { TileNumberProps } from './tile-face';
import { TileFull, TileSheet, TileSide } from './tile-full';

export function FaceSkeleton() {
  return (
    <>
      <NumberSkeleton className='w-24' />
      {/* 옆으로 밀려난 칸은 설명을 숨긴다. 설명과 같은 이름이라 이 뼈대도 함께 숨는다. */}
      <div data-slot='tile-caption'>
        <Skeleton className='h-4 w-1/2 bg-tile-line' />
      </div>
    </>
  );
}

/** 숫자 한 줄의 뼈대다. 숫자와 줄 높이가 같다. 옆으로 밀려난 칸은 내용을 가운데에 놓으므로, 높이가 다르면 숫자가 들어올 때 제목까지 밀린다. */
export function NumberSkeleton({
  size = 'lead',
  asideOnly = false,
  className
}: Pick<TileNumberProps, 'size' | 'asideOnly'> & { readonly className?: string }) {
  return (
    <div data-slot='tile-number' data-size={size} data-aside-only={asideOnly || undefined}>
      <div className='flex min-h-lh items-center'>
        <Skeleton className={cn('h-[0.8em] bg-tile-line', className)} />
      </div>
    </div>
  );
}

const ROWS = [0, 1, 2, 3, 4, 5];

/** 뼈대가 떠오르는 움직임의 이름이다(`expand-board.css`). 뼈대 조각의 깜빡임도 같은 이벤트를 올려 보내므로 이름으로 가린다. */
const APPEAR = 'tile-appear';

export function FullSkeleton({ onShown }: { readonly onShown: () => void }) {
  return (
    <div
      data-slot='full-skeleton'
      onAnimationStart={(event) => {
        if (event.animationName === APPEAR) onShown();
      }}
    >
      <TileFull>
        <TileSide>
          <Skeleton className='h-14 w-2/5 bg-tile-line' />
          <Skeleton className='h-4 w-3/5 bg-tile-line' />
        </TileSide>
        <TileSheet title={<Skeleton className='h-5 w-32' />}>
          {ROWS.map((row) => (
            <Skeleton key={row} className='mb-3 h-11 w-full' />
          ))}
        </TileSheet>
      </TileFull>
    </div>
  );
}
