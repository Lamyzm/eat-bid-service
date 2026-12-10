/**
 * @module 책임: 전체 화면 상태(없는 화면·문제·끊김) 한 덩이의 꼴(그림·제목·사실 줄·단추 줄)을 소유한다. 글과 그림 열쇠는 부르는 쪽이
 * 상태 사전에서 꺼내 넘긴다 — 이 부품은 사전을 읽지 않아 어느 상태든 같은 꼴로 그린다.
 */
import type { ArtKey } from '@eatbid/state-words';
import type { ReactNode, Ref } from 'react';

import { cn } from '@/shared/lib/cn';

import { PageStateArt } from './state-art';

type StatePageProps = {
  readonly art: ArtKey;
  readonly title: string;
  /** 한 줄에 한 사실이다(참조 번호 같은). 없으면 줄을 만들지 않는다. */
  readonly detail?: readonly string[];
  readonly actions?: ReactNode;
  /** 실패는 `alert`, 그 밖은 `status`다(state-words §5). */
  readonly role?: 'status' | 'alert';
  /** 이 덩이가 화면의 첫 제목이면 `h1`, 화면 머리 아래에 들어가면 `h2`다. */
  readonly headingLevel?: 1 | 2;
  readonly titleRef?: Ref<HTMLHeadingElement>;
  readonly className?: string;
};

export function StatePage({
  art,
  title,
  detail = [],
  actions,
  role = 'status',
  headingLevel = 1,
  titleRef,
  className
}: StatePageProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div
      data-slot='state-page'
      className={cn('grid w-full justify-items-center gap-3 px-4 py-12 text-center', className)}
    >
      {/* 알림 영역은 상태를 말하는 그림·제목·사실 줄까지만이다. 단추 줄까지 감싸면 낭독기가 단추 이름을 상태처럼 읽는다. */}
      <div role={role} className='grid justify-items-center gap-3'>
        <PageStateArt art={art} />
        <Heading
          ref={titleRef}
          tabIndex={-1}
          className='mt-2 text-title font-extrabold tracking-tight text-balance outline-none'
        >
          {title}
        </Heading>
        {detail.map((line) => (
          <p key={line} className='text-body text-ink-2 tabular-nums'>
            {line}
          </p>
        ))}
      </div>
      {actions === undefined ? null : (
        <div className='mt-5 flex flex-wrap justify-center gap-2'>{actions}</div>
      )}
    </div>
  );
}
