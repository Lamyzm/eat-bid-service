/** @module 책임: 짧은 상태 라벨을 텍스트와 함께 전달하는 공통 Badge(옛 칩 꼴과 부품판 `kit` 표지) 표면의 시각 variant를 소유한다. */
import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib/cn';

// canonical UI는 전환할 속성을 적는다. badge가 실제로 바꾸는 것은 색·배경·테두리와 focus ring뿐이고,
// `transition-all`은 layout 속성까지 함께 애니메이션해 목록이 길어질 때 비용이 눈에 띈다.
const badgeVariants = cva(
  'group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-chip border border-transparent px-2 py-0.5 text-label font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-4!',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground [a]:hover:bg-primary/80',
        secondary: 'bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80',
        caution: 'bg-caution-weak text-caution',
        destructive:
          'bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20',
        outline: 'bg-muted text-muted-foreground [a]:hover:text-foreground',
        ghost: 'hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50',
        link: 'text-primary underline-offset-4 hover:underline',
        // 부품판 표지(20·반경 5·안쪽 4, 글 13/500). 회색 하나다 — `전국 값`·`내 사업장`·`명단 대기`·`이 공고`가 모두 이 꼴이고
        // 색으로 뜻을 나누지 않는다. 까닭(넣은 기록 N건 등)은 표지 글이 아니라 부르는 자리가 title·숨은 글·아래 줄로 붙인다.
        kit: 'h-badge rounded-badge px-badge py-0 text-table leading-none font-medium bg-press text-ink-2'
      }
    },
    defaultVariants: {
      variant: 'default'
    }
  }
);

function Badge({
  className,
  variant = 'default',
  render,
  ...props
}: useRender.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: 'span',
    props: mergeProps<'span'>(
      {
        className: cn(badgeVariants({ variant }), className)
      },
      props
    ),
    render,
    state: {
      slot: 'badge',
      variant
    }
  });
}

export { Badge, badgeVariants };
