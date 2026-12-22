/**
 * @module 책임: 홈·결과·공고 상세의 판 머리 한 꼴 — 판 제목(20/28), 제목 옆 보조 글 한 덩이, 오른쪽 조작 자리와 끝의 `전체 ›` 링크 — 을 그린다
 * (PDR-0035 공통, 시안 `.ph`, #1177). 링크 주소는 부르는 화면이 routing에서 만들어 넘긴다.
 */
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

interface PanelHeadingProps {
  readonly title: string;
  /** 화면 제목(h1) 아래의 판 제목이라 기본은 h2다. 판 안의 판은 h3을 쓴다. */
  readonly as?: 'h2' | 'h3';
  readonly id?: string;
  /** 제목 옆 보조 글 한 덩이(건수·기준 시각·고른 사업장)다. 줄이 모자라면 보조 글이 먼저 말줄임으로 줄고, 제목은 줄이 제목보다 좁을 때만 줄인다(시안 `.ph h2` 말줄임). */
  readonly note?: ReactNode;
  /** 제목 줄 오른쪽의 조작(보기 바꾸기·고르기)이다. `전체 ›`보다 앞에 선다. */
  readonly actions?: ReactNode;
  /** 오른쪽 끝 `전체 ›` 링크다. 없으면 두지 않는다. */
  readonly more?: { readonly href: Route; readonly label?: string };
  readonly className?: string;
}

/**
 * 제목 줄은 높이 32 이상이고 줄 안 요소는 가운데에 선다(시안 마감 패스 `.pol .ph`). 보조 글이 늦게 와도(읽는 중 뼈대 → 글) 줄 높이는 그대로다.
 * `전체 ›`의 접근 가능한 이름은 판 이름을 앞에 붙인다 — 한 화면에 `전체`가 여럿이라 이름만으로는 어느 판의 전체인지 모른다.
 */
export function PanelHeading({
  title,
  as: Heading = 'h2',
  id,
  note,
  actions,
  more,
  className
}: PanelHeadingProps) {
  const moreLabel = more?.label ?? '전체';
  return (
    <div
      data-slot='panel-heading'
      className={cn('flex min-h-8 min-w-0 items-center gap-4', className)}
    >
      <Heading
        id={id}
        className='min-w-0 shrink truncate text-section font-extrabold tracking-[-0.01em] text-ink-1'
      >
        {title}
      </Heading>
      {note === undefined ? (
        <span className='flex-1' />
      ) : (
        <span className='min-w-0 flex-1 truncate text-table leading-5 font-medium text-ink-3'>
          {note}
        </span>
      )}
      {actions}
      {more === undefined ? null : (
        <Link
          href={more.href}
          aria-label={`${title} ${moreLabel} 보기`}
          className='pressable inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-0.5 rounded-focus px-1 text-label font-semibold text-brand-strong outline-hidden hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-brand'
        >
          {moreLabel}
          <Icons.chevronRight aria-hidden className='size-4' />
        </Link>
      )}
    </div>
  );
}
