/**
 * @module 책임: 공고 상세의 머리 줄 — 돌아가기, 제목, 사실 한 줄, 오른쪽 단추 — 과 위 머리의 기준 사업장 자리를 정한다. 사실은 다 들어가지 않으면 뒤 항목부터 통째로
 * 숨는다. 읽는 동안의 뼈대, 읽은 뒤, 실패 화면이 같은 줄을 쓴다.
 */
import type { ReactNode } from 'react';

import { HeaderSlot } from '@/shared/ui/workspace-dock-slots';

import { AuctionBackLink } from './auction-back-link';

export function AuctionHeaderRow({
  title,
  badge,
  facts = [],
  actions,
  primary,
  picker
}: {
  readonly title: ReactNode;
  readonly badge?: ReactNode;
  readonly facts?: readonly string[];
  readonly actions?: ReactNode;
  readonly primary?: ReactNode;
  readonly picker?: ReactNode;
}) {
  return (
    <>
      <HeaderSlot>
        <div className='flex h-10 items-center justify-end'>{picker}</div>
      </HeaderSlot>
      <header className='flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 pb-3 lg:h-14 lg:flex-nowrap'>
        <AuctionBackLink />
        <h1 className='min-w-0 truncate text-title font-extrabold text-ink-1 max-lg:flex-1 lg:max-w-1/2'>
          {title}
        </h1>
        {/* 좁은 화면은 여기서 줄을 바꾼다. 제목 줄에는 이름과 주 단추만 남는다. */}
        <span aria-hidden className='order-1 h-0 w-full lg:hidden' />
        <div className='max-lg:order-1 empty:hidden'>{badge}</div>
        {/* 한 줄 높이만 남긴다. 다음 줄로 넘어간 사실은 잘린 글 없이 통째로 숨는다. */}
        <ul className='flex h-6 min-w-0 flex-wrap gap-x-4.5 overflow-hidden text-control text-ink-2 tabular-nums flex-1 max-lg:order-1'>
          {facts.map((fact) => (
            <li key={fact} className='leading-6 whitespace-nowrap'>
              {fact}
            </li>
          ))}
        </ul>
        <div className='flex shrink-0 items-center gap-1 max-lg:order-2 max-lg:w-full'>
          {picker === undefined ? null : <div className='w-40 lg:hidden'>{picker}</div>}
          {actions}
        </div>
        {primary}
      </header>
    </>
  );
}
