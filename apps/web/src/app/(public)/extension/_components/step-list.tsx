/** @module 책임: 넓은 창에서 사진 왼쪽에 붙는 단계 이름 목록을 그린다. 누르면 그 단계로 옮기고 지금 단계를 표시한다. */
'use client';

import { cn } from '@/shared/lib/cn';

import { useCurrentStep } from '../_hooks/use-current-step';

export function StepList({
  steps
}: {
  readonly steps: readonly { readonly id: string; readonly title: string }[];
}) {
  const { current, pick } = useCurrentStep(steps.map((step) => step.id));
  return (
    <nav
      aria-label='설치 단계'
      className='sticky top-[calc(var(--workspace-header-height)+1rem)] max-lg:hidden'
    >
      <ol className='grid gap-1'>
        {steps.map((step, index) => (
          <li key={step.id}>
            <a
              href={`#${step.id}`}
              aria-current={index === current ? 'step' : undefined}
              onClick={(event) => {
                // 누른 사람의 초점은 링크에 남는다. 마우스와 키보드의 누름 사건이 잡아 둔 단계를 먼저 풀고 여기서 다시 잡는다.
                event.currentTarget.focus();
                pick(index);
              }}
              className={cn(
                'pressable flex min-h-11 items-center gap-2.5 rounded-control px-3 text-label font-semibold break-keep text-ink-2 outline-none hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50',
                'aria-[current=step]:bg-brand-weak aria-[current=step]:font-bold aria-[current=step]:text-ink-1'
              )}
            >
              <span aria-hidden className='w-4 flex-none text-center tabular-nums'>
                {index + 1}
              </span>
              {step.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
