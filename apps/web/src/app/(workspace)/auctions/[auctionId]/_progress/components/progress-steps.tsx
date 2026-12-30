/** @module 책임: 공고가 지나는 단계를 세로로 잇고 지금 단계를 크게 보인다. 높이는 부르는 쪽이 준 자리를 채운다. 재공고로 가는 링크는 펼친 칸에서만 건다. */
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';
import { cn } from '@/shared/lib/cn';

import type { ProgressStep } from '../utils/progress';

export function ProgressSteps({
  steps,
  failed,
  linked = false
}: {
  readonly steps: readonly ProgressStep[];
  readonly failed: boolean;
  readonly linked?: boolean;
}) {
  return (
    <ol
      data-slot='progress-steps'
      className='flex min-h-0 flex-1 flex-col text-control'
    >
      {steps.map(({ name, note, state, auctionId }, index) => (
        <li
          key={name}
          aria-current={state === 'now' ? 'step' : undefined}
          className='relative flex min-h-0 flex-1 items-center gap-2'
        >
          {index === steps.length - 1 ? null : (
            <span
              aria-hidden
              className={cn(
                'absolute top-1/2 left-3 h-full w-0.5',
                state === 'done' ? 'bg-tile-ink' : 'bg-tile-line'
              )}
            />
          )}
          <span aria-hidden className='relative grid size-6.5 shrink-0 place-items-center'>
            <StepDot state={state} failed={failed} />
          </span>
          <b className={cn('font-bold whitespace-nowrap', state === 'now' && 'text-body')}>
            {name}
          </b>
          <span className='ml-auto truncate text-label font-semibold tabular-nums'>
            {linked && auctionId !== null ? (
              <Link
                href={buildAuctionRoute({ auctionId })}
                className='underline underline-offset-4 transition-opacity hover:opacity-80 focus-visible:outline-tile-ink'
              >
                재공고 보기
              </Link>
            ) : (
              note
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

function StepDot({
  state,
  failed
}: {
  readonly state: ProgressStep['state'];
  readonly failed: boolean;
}) {
  if (state === 'now')
    return (
      <span
        className={cn(
          'size-6 rounded-full border-3 border-tile-ground ring-2 ring-tile-line',
          failed ? 'bg-line-2' : 'bg-plot-won'
        )}
      />
    );
  return (
    <span
      className={cn(
        'size-3.5 rounded-full border-2 border-tile-ink',
        state === 'done' ? 'bg-tile-ink' : 'bg-tile-ground'
      )}
    />
  );
}
