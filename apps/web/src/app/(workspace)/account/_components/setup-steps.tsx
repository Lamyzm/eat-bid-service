/** @module 책임: 머리 오른쪽의 준비 단계 셋을 그린다. 끝난 단계는 체크, 지금 단계는 파란 번호이고, 누르면 그 칸이 펼쳐진다. 모두 끝났으면 그리지 않는다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { useOpenTile } from '@/shared/ui/expand-board/use-open-tile';
import { Icons } from '@/shared/ui/icons';

import { useSetupSteps } from '../_hooks/use-setup-steps';

const STATE_TEXT = { done: '끝남', current: '지금 할 일', later: '아직' } as const;

export function SetupSteps() {
  const steps = useSetupSteps();
  const { open } = useOpenTile();
  if (steps.length === 0) return null;
  return (
    <ol
      aria-label='준비 단계'
      className='ml-auto flex gap-1.5 max-lg:order-1 max-lg:w-full max-lg:*:flex-1'
    >
      {steps.map(({ tileId, label, state }, index) => (
        <li key={tileId} aria-current={state === 'current' ? 'step' : undefined}>
          <Button
            type='button'
            variant='neutral'
            className={cn(
              'h-10 w-full gap-1.5 rounded-cta px-2.5 text-label lg:pr-3.5',
              state === 'current' && 'bg-brand-weak text-brand-strong hover:bg-brand-weak-2',
              state !== 'current' && 'text-ink-2'
            )}
            onClick={() => open(tileId)}
          >
            {state === 'done' ? (
              <Icons.check aria-hidden className='size-5 text-brand' strokeWidth={2.6} />
            ) : (
              <span
                aria-hidden
                className={cn(
                  'grid size-5.5 place-items-center rounded-full text-table',
                  state === 'current' ? 'bg-brand text-on-brand' : 'bg-line text-ink-2'
                )}
              >
                {index + 1}
              </span>
            )}
            {label}
            <span className='sr-only'>, {STATE_TEXT[state]}</span>
          </Button>
        </li>
      ))}
    </ol>
  );
}
