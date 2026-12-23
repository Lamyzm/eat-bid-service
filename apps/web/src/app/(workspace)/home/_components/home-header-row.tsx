/**
 * @module 책임: 홈 화면의 제목(읽기 도구용)과 날짜·사업장 고르기의 자리를 정한다. 넓은 창에서는 위 머리의 찾기와 계정 사이에 서서 판이 머리 바로 아래에서
 * 시작하고, 머리에 자리가 없는 좁은 창에서는 판 위 한 줄에 선다. 읽는 동안의 뼈대와 읽은 뒤가 같은 자리를 쓴다. 수집이 늦으면 날짜 자리에 늦음 표지가 선다.
 */
import type { ReactNode } from 'react';

import { HeaderSlot } from '@/shared/ui/workspace-dock-slots';

export function HomeHeaderRow({
  now,
  late = null,
  picker
}: {
  readonly now?: ReactNode;
  /** 수집이 늦을 때만 있다. 좁은 머리에서도 숨지 않는다. */
  readonly late?: ReactNode;
  readonly picker?: ReactNode;
}) {
  return (
    <>
      <h1 className='sr-only'>홈</h1>
      <HeaderSlot>
        <div className='flex h-10 items-center justify-end gap-2 xl:gap-3'>
          {/* 둘이 다 들어가지 않는 폭(1280 아래)에서는 날짜를 숨긴다. 사업장이 한 곳이라 고르기가 없으면 그 자리에 날짜가 선다. */}
          {late ?? <div className='min-w-0 max-xl:not-only:hidden'>{now}</div>}
          {picker}
        </div>
      </HeaderSlot>
      {/* 사업장이 한 곳이라 고르기가 없어도 줄 높이는 같다. 판의 자리와 높이가 계정마다 다르지 않다. */}
      <div className='flex h-12 shrink-0 items-start lg:hidden'>
        <div className='flex h-10 min-w-0 flex-1 items-center justify-between gap-3'>
          {late ?? <div className='min-w-0'>{now}</div>}
          {picker}
        </div>
      </div>
    </>
  );
}
