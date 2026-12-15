/**
 * @module 책임: 공고 상세와 그 로딩·오류·없음 화면이 함께 쓰는 틀(작업면 폭 틀·돌아가는 꺾쇠·머리 자리·본문)을 소유한다. 같은 틀이라 불러오는 동안과
 * 다 불러온 뒤의 칸이 같은 자리에 선다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';
import { PageFrame } from '@/shared/ui/page-frame';

/** 돌아가는 화면이다. 개찰 전 공고는 넣을 공고에서, 개찰 뒤 공고는 결과에서 들어온다. */
export type AuctionBack =
  | { readonly href: '/work'; readonly label: '넣을 공고' }
  | { readonly href: '/today'; readonly label: '결과' };

export const WORK_BACK: AuctionBack = { href: '/work', label: '넣을 공고' };
export const RESULTS_BACK: AuctionBack = { href: '/today', label: '결과' };

export function AuctionFrame({
  back,
  heading,
  children
}: {
  readonly back: AuctionBack;
  /** 학교 이름 제목(`h1 id='auction-title'`)을 담은 머리다. */
  readonly heading: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width='panels' labelledBy='auction-title' slot='auction-detail' className='gap-4'>
      {/* 돌아가기 단추는 넓은 창에서 틀 왼쪽 여백에 내어 놓는다 — 화면 제목의 왼쪽 끝이 위 머리 로고와 한 세로줄이어야 해서다(#305). */}
      <div className='relative flex min-w-0 items-start gap-1'>
        <Link
          href={back.href}
          aria-label={`${back.label}로 돌아가기`}
          className='-ml-2 inline-flex size-8 shrink-0 items-center justify-center rounded-chip text-ink-2 hover:bg-press hover:text-ink-1 md:absolute md:top-0 md:-left-8 md:ml-0'
        >
          <Icons.chevronLeft aria-hidden className='size-5' />
        </Link>
        <div className='min-w-0 flex-1'>{heading}</div>
      </div>
      {children}
    </PageFrame>
  );
}

/** 제목만 아는 화면(로딩·오류·없음)의 머리다. */
export function AuctionTitle({ children }: { readonly children: ReactNode }) {
  return (
    <h1 id='auction-title' className='text-title font-extrabold tracking-tight text-ink-1'>
      {children}
    </h1>
  );
}
