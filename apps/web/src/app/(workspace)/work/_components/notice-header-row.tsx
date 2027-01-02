/**
 * @module 책임: 넣을 공고의 제목(읽기 도구용)과 사업장 고르기의 자리를 정한다. 넓은 창에서는 위 머리의 찾기와 계정 사이에 서서 판이 머리 바로 아래에서 시작하고,
 * 머리에 자리가 없는 좁은 창에서는 판 위 한 줄에 선다. 읽는 동안의 뼈대와 읽은 뒤가 같은 자리를 쓴다. 수집이 늦으면 그 표지가 찾기 왼쪽에 선다.
 */
import type { ReactNode } from 'react';

import { DockSlot, HeaderSlot } from '@/shared/ui/workspace-dock-slots';

export function NoticeHeaderRow({
  late = null,
  picker,
  pass = null
}: {
  /** 수집이 늦을 때만 있다. 좁은 창에서도 숨지 않는다. */
  readonly late?: ReactNode;
  readonly picker?: ReactNode;
  /** 이용권이 없는 계정의 한 줄이다. 있을 때만 판 위에 선다. */
  readonly pass?: ReactNode;
}) {
  return (
    <>
      <h1 className='sr-only'>넣을 공고</h1>
      {late === null ? null : <DockSlot slot='header-notice'>{late}</DockSlot>}
      <HeaderSlot>
        <div className='flex h-10 items-center justify-end'>{picker}</div>
      </HeaderSlot>
      {/* 등록한 사업장이 없어도 줄 높이는 같다. 판의 자리와 높이가 계정마다 다르지 않다. */}
      <div className='flex h-12 shrink-0 items-start lg:hidden'>
        <div className='flex h-10 min-w-0 flex-1 items-center justify-between gap-3'>
          {/* 글줄은 그대로 두고 누를 자리만 위아래로 4px씩 넓혀 44px로 만든다. */}
          <div className='-mx-2 flex min-w-0 *:relative *:after:absolute *:after:inset-x-0 *:after:-inset-y-1'>
            {picker}
          </div>
          {late}
        </div>
      </div>
      {pass === null ? null : (
        <div className='flex min-h-10 shrink-0 items-center pb-2'>{pass}</div>
      )}
    </>
  );
}
