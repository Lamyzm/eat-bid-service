/**
 * @module 책임: 처음 쓰는 사람의 길 — 카드 위 `처음이면` 띠와 답 칸의 시작하기 순서(단계 글 넷으로 가는 번호 목록) — 를 그린다. 준비 순서
 * 블록 끝의 `도움말` 링크(`#start`)가 이 순서로 온다.
 */
import { buttonVariants } from '@/shared/ui/button';

import { HelpPick } from './help-selection';

export function HelpStartBand({ startId }: { readonly startId: string }) {
  return (
    <section
      aria-label='처음 쓰는 분'
      className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-panel bg-panel px-4.5 py-3.5 shadow-panel'
    >
      <p className='text-label text-ink-3'>
        <b className='font-bold text-ink-1'>처음이면</b> 로그인부터 확장 열기까지 네 단계예요
      </p>
      <HelpPick id={startId} className={buttonVariants({ variant: 'neutral' })}>
        시작하는 순서 보기
      </HelpPick>
    </section>
  );
}

export function HelpStartSteps({
  startId,
  steps
}: {
  readonly startId: string;
  readonly steps: readonly { readonly id: string; readonly title: string }[];
}) {
  return (
    <article
      id={startId}
      aria-labelledby={`${startId}-title`}
      tabIndex={-1}
      className='grid scroll-mt-28! gap-4 outline-none'
    >
      <h2 id={`${startId}-title`} className='text-heading font-bold text-ink-1'>
        시작하기
      </h2>
      <ol className='grid gap-2'>
        {steps.map((step, index) => (
          <li key={step.id}>
            <HelpPick
              id={step.id}
              className='pressable flex min-h-12 items-center gap-3 rounded-control bg-surface px-3.5 text-label font-semibold text-ink-1 outline-none hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50'
            >
              <span
                aria-hidden='true'
                className='inline-flex size-7 flex-none items-center justify-center rounded-full bg-press text-table font-bold text-ink-1'
              >
                {index + 1}
              </span>
              <span className='flex-1'>{step.title}</span>
              <span aria-hidden='true' className='text-ink-3'>
                ›
              </span>
            </HelpPick>
          </li>
        ))}
      </ol>
    </article>
  );
}
