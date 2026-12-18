/**
 * @module 책임: 결과 두 탭이 함께 쓰는 머리 판 — 제목 `결과`·기준 줄·보기 탭과, 내 공고 탭에서만 그 아래 서는 `오늘 개찰` 줄 자리 — 을
 * 그린다(시안 R3 `.card.head`). 기준 줄과 오늘 줄의 글은 각 탭이 정해 넘긴다.
 */
import type { ReactNode } from 'react';

import { ResultsTabs } from './results-tabs';

export function ResultsHead({
  tab,
  meta,
  children
}: {
  readonly tab: 'mine' | 'others';
  /** 제목 아래 기준 줄(`11-24 (화) 10:40 기준 · 개찰한 내 공고`). 아직 모르면 같은 높이의 빈 줄이다. */
  readonly meta: string | null;
  /** 보기 탭 아래 `오늘 개찰` 줄이다. 다른 공고 탭과 실패 상태에는 없다. */
  readonly children?: ReactNode;
}) {
  return (
    <section
      aria-labelledby='results-title'
      data-slot='results-head'
      className='rounded-summary bg-panel p-5 shadow-panel max-sm:p-4'
    >
      <h1 id='results-title' className='text-title font-bold tracking-tight'>
        결과
      </h1>
      <p className='mt-0.5 min-h-5 text-label text-ink-2 tabular-nums'>{meta}</p>
      <ResultsTabs current={tab} />
      {children}
    </section>
  );
}
