/** @module 책임: 화면이 사실 묶음을 얹는 공통 Card(지면 위 흰 판, 테두리 없음) 표면과 부품판 판·요약 상자 갈래, 머리말·본문·꼬리 slot의 시각 규칙을 소유한다. */
import * as React from 'react';

import { cn } from '@/shared/lib/cn';

// 부품판 판 둘(2026-12-14). `kit`은 흰 판·반경 12·고리 그림자(`shadow-panel`)이고 판 머리 16/20 안쪽, `summary`는 답 상자 —
// 지면 회색 면·반경 16·그림자 없음 — 이다. 판 안에 판을 두지 않으므로 summary는 kit 판 안에 놓지 않는다.
const CARD_VARIANT = {
  default: null,
  kit: 'gap-0 rounded-panel bg-panel py-0 text-ink-2 shadow-panel [--card-spacing:--spacing(5)]',
  summary: 'gap-0 rounded-summary bg-surface py-0 text-ink-2 [--card-spacing:--spacing(5)]'
} as const;

function Card({
  className,
  size = 'default',
  variant = 'default',
  ...props
}: React.ComponentProps<'div'> & {
  size?: 'default' | 'sm';
  readonly variant?: keyof typeof CARD_VARIANT;
}) {
  return (
    <div
      data-slot='card'
      data-size={size}
      data-variant={variant}
      className={cn(
        // 판은 테두리 없이 지면 회색 위의 흰 판이다(#240). 구분은 바탕 차이가 맡고 그림자는 떠 있는 판에만 둔다.
        'group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-panel bg-card py-(--card-spacing) text-card-foreground [--card-spacing:--spacing(5)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(4)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-panel *:[img:last-child]:rounded-b-panel',
        CARD_VARIANT[variant],
        className
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='card-header'
      className={cn(
        'group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-panel px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)',
        className
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='card-title'
      className={cn('text-body leading-snug font-bold', className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='card-description'
      className={cn('text-label text-muted-foreground', className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='card-action'
      className={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot='card-content' className={cn('px-(--card-spacing)', className)} {...props} />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='card-footer'
      className={cn('flex items-center rounded-b-panel p-(--card-spacing)', className)}
      {...props}
    />
  );
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent };
