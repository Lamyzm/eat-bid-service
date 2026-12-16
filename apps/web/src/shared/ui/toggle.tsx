/** @module 책임: 눌림과 풀림 두 상태를 오가는 단추 하나와 그 모양 변형(옛 꼴·부품판 범례)을 공식 Toggle로 제공한다. */
'use client';

import { Toggle as TogglePrimitive } from '@base-ui/react/toggle';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/shared/lib/cn';

const toggleVariants = cva(
  "group/toggle inline-flex items-center justify-center gap-1 rounded-lg text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow] outline-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-pressed:bg-muted data-[state=on]:bg-muted dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border border-input bg-transparent hover:bg-muted',
        // 그림 범례 토글: 글 13 `ink-2`, 바탕 없음. 꺼지면 흐린 `ink-3` 글만 — 취소선은 "없음"으로 읽혀 쓰지 않는다(사장님 2026-12-15). 켜짐은 aria-pressed가 말한다.
        // 눌림 면(aria-pressed:bg-muted)을 지운다 — 범례는 켜진 것이 기본이라 면을 칠하면 모든 범례가 눌린 단추로 보인다.
        legend:
          'h-auto min-w-0 gap-1.5 rounded-focus bg-transparent px-0 text-table font-normal text-ink-2 hover:bg-transparent hover:text-ink-1 aria-pressed:bg-transparent data-[state=on]:bg-transparent not-aria-pressed:text-ink-3'
      },
      size: {
        default:
          'h-8 min-w-8 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        sm: "h-7 min-w-7 rounded-[min(var(--radius-md),12px)] px-2.5 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-9 min-w-9 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        // 범례 글 줄 높이 그대로. 누르는 자리는 글과 점까지라 높이를 따로 두지 않는다.
        legend: 'h-auto'
      }
    },
    defaultVariants: {
      variant: 'default',
      size: 'default'
    }
  }
);

function Toggle({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive
      data-slot='toggle'
      className={cn(
        toggleVariants({ variant, size: variant === 'legend' ? 'legend' : size, className })
      )}
      {...props}
    />
  );
}

export { Toggle, toggleVariants };
