/** @module 책임: 여럿 중 하나를 고르는 공식 Radio Group과 각 고름 칸(동그라미 꼴·칩 꼴·그림 띠 분절 꼴)을 제공한다. */
'use client';

import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import { cn } from '@/shared/lib/cn';

function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      data-slot='radio-group'
      className={cn('grid w-full gap-2', className)}
      {...props}
    />
  );
}

function RadioGroupItem({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot='radio-group-item'
      className={cn(
        'group/radio-group-item peer relative flex not-data-disabled:cursor-pointer aspect-square size-4 shrink-0 rounded-full border border-input outline-none [:where([data-slot=field-label]:has(>[data-slot=field])):has(:focus-visible)_&]:ring-0 [:where([data-slot=field-label]:has(>[data-slot=field])):has(:focus-visible)_&]:not-data-checked:border-input after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground [:where([data-slot=field-label]:has(>[data-slot=field])):has(:focus-visible)_&]:data-checked:border-primary dark:data-checked:bg-primary',
        className
      )}
      {...props}
    >
      <RadioPrimitive.Indicator
        data-slot='radio-group-indicator'
        className='flex size-4 items-center justify-center'
      >
        <span className='absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground' />
      </RadioPrimitive.Indicator>
    </RadioPrimitive.Root>
  );
}

/**
 * 글이 칸 안에 들어가는 칩 꼴 고름 칸이다. 공식 `RadioGroupItem`은 동그라미 표시만 그리고 글을 자식으로 받지 않아, 선택지 몇 개를 한눈에
 * 비교하는 칩 줄(`ChoiceChips`)을 위해 같은 Base UI Radio에 칩 모양만 입힌다(#882). 고름·화살표 이동·초점은 Radio Group이 소유한다.
 */
function RadioGroupChip({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot='radio-group-chip'
      className={cn(
        'pressable inline-flex h-10 not-data-disabled:cursor-pointer items-center gap-1.5 rounded-control bg-press px-3.5 text-body text-ink-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:text-ink-3 data-checked:bg-brand-weak data-checked:font-bold data-checked:text-brand-strong',
        className
      )}
      {...props}
    />
  );
}

/**
 * 그림 띠의 분절 단추 칸(보기·기간, screen-system §9.6)이다. 28·반경 7·13, 고른 것은 눌림 회색 면 + 굵게이고 파랑은 쓰지 않는다 — 차트 판에
 * 파랑은 하한 위 내 점뿐이다(#994). 하나만 고르는 묶음이라 눌림 단추(Toggle)가 아니라 라디오로 읽힌다. 초점은 검정 테다(사장님 결정 2026-12-16).
 */
function RadioGroupSegment({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot='radio-group-segment'
      className={cn(
        'inline-flex h-chip min-w-0 not-data-disabled:cursor-pointer items-center justify-center rounded-chip px-chip text-table font-medium whitespace-nowrap text-ink-3 outline-none hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink-1 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-checked:bg-press data-checked:font-bold data-checked:text-ink-1',
        className
      )}
      {...props}
    />
  );
}

export { RadioGroup, RadioGroupChip, RadioGroupItem, RadioGroupSegment };
