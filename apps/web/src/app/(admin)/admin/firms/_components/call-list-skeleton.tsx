/** @module 책임: 전화할 곳을 읽는 동안 위 칸 셋과 목록 줄의 자리를 잡는다. 칸의 배치는 읽은 뒤의 화면과 같은 값을 쓴다(#1689). */
import { Skeleton } from '@/shared/ui/skeleton';

import { FirmsFrame } from './firms-frame';

/** 위 칸 셋의 배치다. 좁으면 파란 칸이 한 줄을 다 쓰고 나머지 둘이 아래에 나란히 선다. */
export const CALL_TILES =
  'grid min-h-58 grid-cols-2 gap-3 @max-3xl/calls:auto-rows-[minmax(13rem,auto)] @3xl/calls:grid-cols-[minmax(21rem,1fr)_minmax(0,1.15fr)_minmax(0,0.9fr)]';

export function CallListScreenSkeleton() {
  return (
    <FirmsFrame titleId='call-list-title-loading' aside={<OrderButtonSkeleton />}>
      <CallBoardSkeleton />
    </FirmsFrame>
  );
}

/**
 * `통화 대본`과 `순서 바꾸기`의 자리다. 순서를 바꾸는 동안에는 앞의 것이 `그대로 두기`로 바뀐다. 그때 아래가 밀리거나 누른 단추가 옆으로 가지 않게, 두 단추의 폭을 늘 잡고 누른 단추를 바깥쪽
 * 끝에 둔다. 좁으면 탭 아래 왼쪽이고, 넓으면 탭과 같은 줄의 오른쪽이다.
 */
export const ORDER_BUTTONS =
  'flex min-w-52 items-center justify-end gap-2 @max-lg/firms:min-w-72 @max-lg/firms:flex-row-reverse';

function OrderButtonSkeleton() {
  return (
    <div className={ORDER_BUTTONS}>
      <Skeleton aria-hidden className='h-11 w-20 rounded-control' />
      <Skeleton aria-hidden className='h-11 w-25 rounded-control' />
    </div>
  );
}

/** 위 칸 셋의 뼈대다. 목록은 있는데 펼칠 업체를 아직 모를 때도 쓴다. */
export function CallTilesSkeleton() {
  return (
    <div className={CALL_TILES} aria-hidden>
      <Skeleton className='rounded-[24px] @max-3xl/calls:col-span-2' />
      <Skeleton className='rounded-[24px]' />
      <Skeleton className='rounded-[24px]' />
    </div>
  );
}

function CallBoardSkeleton() {
  return (
    <div className='@container/calls grid gap-3' aria-hidden>
      <CallTilesSkeleton />
      <div className='rounded-panel bg-panel px-2 pb-2 shadow-panel'>
        <div className='h-11.5 @max-2xl/calls:hidden' />
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className='flex h-16 items-center px-3 @max-2xl/calls:h-32'>
            <Skeleton className='h-10 w-full' />
          </div>
        ))}
      </div>
    </div>
  );
}
