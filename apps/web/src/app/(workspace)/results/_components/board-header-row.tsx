/**
 * @module 책임: 결과 화면의 제목·기간 고르기 줄과 사업장 고르기의 자리를 정한다. 사업장 고르기는 넓은 창에서 위 머리의 찾기와 계정 사이에, 머리에 자리가 없는 좁은
 * 창에서 제목 줄 오른쪽에 선다. 읽는 동안의 뼈대와 읽은 뒤가 같은 자리를 쓴다. 수집이 늦으면 그 표지가 찾기 왼쪽에 선다. 넣지 않은 공고의
 * 낙찰을 보는 화면으로 가는 링크도 이 줄 오른쪽 끝에 둔다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import { DockSlot, HeaderSlot } from '@/shared/ui/workspace-dock-slots';

import { QUIET_LINK } from '../_utils/quiet-link';

export function BoardHeaderRow({
  late = null,
  period,
  picker
}: {
  /** 수집이 늦을 때만 있다. 좁은 창에서도 숨지 않는다. */
  readonly late?: ReactNode;
  readonly period?: ReactNode;
  readonly picker?: ReactNode;
}) {
  return (
    <>
      {late === null ? null : <DockSlot slot='header-notice'>{late}</DockSlot>}
      <HeaderSlot>
        <div className='flex h-10 items-center justify-end'>{picker}</div>
      </HeaderSlot>
      <div className='flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 pb-3 max-sm:gap-x-2'>
        <h1 className='flex h-10 items-center text-title font-extrabold tracking-tight text-ink-1 max-sm:sr-only'>
          결과
        </h1>
        {/* 기간을 고를 수 없는 화면(빈 화면·실패)에서도 줄 높이는 같다. */}
        <div className='flex h-10 min-w-0 items-center max-sm:order-2 max-sm:w-full'>{period}</div>
        <div className='flex h-10 min-w-0 flex-1 items-center justify-end gap-3 max-sm:justify-between'>
          <div className='-mx-2 flex min-w-0 lg:hidden'>{picker}</div>
          <Link
            href='/results/others'
            className={cn(QUIET_LINK, 'h-10 shrink-0 text-control text-ink-2 hover:text-ink-1')}
          >
            내 지역 최근 30일 낙찰
            <Icons.chevronRight aria-hidden className='size-4 shrink-0' />
          </Link>
          {late === null ? null : <div className='flex lg:hidden'>{late}</div>}
        </div>
      </div>
    </>
  );
}
