/**
 * @module 책임: 제목 줄에서 날짜, 새 결과, 지역, 범위, 사업장 고르기가 설 자리를 창 폭마다 정한다. 넓은 창은 한 줄, 중간 폭은 두 줄, 휴대폰은 세 줄이고 새 결과가
 * 나타나도 줄 수와 높이가 바뀌지 않는다. 사업장 고르기는 넓은 창에서 위 머리로 간다.
 */
import type { ReactNode } from 'react';

import { HeaderSlot } from '@/shared/ui/workspace-dock-slots';

export function HeadingLayout({
  dates,
  fresh = null,
  collected = null,
  area,
  who,
  picker = null
}: {
  readonly dates: ReactNode;
  readonly fresh?: ReactNode;
  /** 마지막 수집 시각이다. 자리가 없는 휴대폰에서는 숨긴다. */
  readonly collected?: ReactNode;
  readonly area: ReactNode;
  readonly who: ReactNode;
  readonly picker?: ReactNode;
}) {
  return (
    <>
      <HeaderSlot>
        <div className='flex h-10 items-center justify-end'>{picker}</div>
      </HeaderSlot>
      <div className='flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 pb-3 max-md:gap-y-2 xl:h-17.5 xl:flex-nowrap xl:pb-0 short:pb-2 short:xl:h-15.5 short:xl:pb-0'>
        <div className='-ml-2.5 flex shrink-0 items-center gap-1 max-md:w-full'>{dates}</div>
        {/* 휴대폰에는 새 결과를 둘 빈자리가 없어 화면 아래에 띄운다. */}
        <div className='flex h-9.5 w-36 shrink-0 items-center max-md:fixed max-md:inset-x-0 max-md:bottom-4 max-md:z-20 max-md:w-full max-md:justify-center max-md:empty:hidden'>
          {fresh}
        </div>
        <div className='ml-1 min-w-0 flex-1 truncate text-control text-ink-2 tabular-nums max-md:hidden'>
          {collected}
        </div>
        <div className='-mr-2 flex min-w-0 max-md:order-last lg:hidden'>{picker}</div>
        <span aria-hidden className='hidden basis-full md:max-xl:block' />
        <div className='min-w-0 max-xl:flex-1 max-md:basis-full'>{area}</div>
        <div className='shrink-0 max-md:min-w-0 max-md:flex-1'>{who}</div>
      </div>
    </>
  );
}
