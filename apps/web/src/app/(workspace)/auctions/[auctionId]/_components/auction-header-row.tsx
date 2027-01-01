/**
 * @module 책임: 공고 상세의 머리 줄 — 돌아가기, 제목, 사실 한 줄, 오른쪽 단추 — 을 정한다. 사실은 다 들어가지 않으면 뒤 항목부터 통째로
 * 숨는다. 읽는 동안의 뼈대, 읽은 뒤, 실패 화면이 같은 줄을 쓴다.
 */
import type { ReactNode } from 'react';

import { AuctionBackLink } from './auction-back-link';

export function AuctionHeaderRow({
  title,
  badge,
  facts = [],
  actions,
  primary
}: {
  readonly title: ReactNode;
  readonly badge?: ReactNode;
  readonly facts?: readonly string[];
  readonly actions?: ReactNode;
  readonly primary?: ReactNode;
}) {
  return (
    <header className='flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 pb-3 max-sm:gap-x-2 lg:h-14 lg:flex-nowrap'>
      <AuctionBackLink />
      <h1 className='min-w-0 truncate text-title font-extrabold text-ink-1 max-lg:flex-1 lg:max-w-1/2'>
        {title}
      </h1>
      <div className='empty:hidden'>{badge}</div>
      {/* 큰 창은 한 줄, 휴대폰은 제목 아래 두 줄이다. 그보다 넘친 사실은 잘린 글 없이 통째로 숨는다. */}
      <ul className='flex h-6 min-w-0 flex-wrap gap-x-4.5 overflow-hidden text-control text-ink-2 tabular-nums max-lg:w-full max-sm:h-12 lg:flex-1'>
        {facts.map((fact) => (
          <li key={fact} className='leading-6 whitespace-nowrap'>
            {fact}
          </li>
        ))}
      </ul>
      {/* 작은 창은 왼쪽부터 서므로 차례를 뒤집는다. `다른 공고`가 비워 둔 자리가 앞에 오면 단추 줄이 빈 채로 시작한다. */}
      <div className='flex shrink-0 items-center gap-1 max-lg:-ml-2.5 max-lg:flex-1 max-lg:flex-row-reverse max-lg:justify-end max-sm:gap-0'>
        {actions}
      </div>
      {primary}
    </header>
  );
}
