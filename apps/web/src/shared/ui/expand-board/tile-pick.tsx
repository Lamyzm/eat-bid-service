/**
 * @module 책임: 접은 칸의 그림에서 달·공고·업체 하나를 따로 누르는 자리를 그린다. 칸 전체를 덮은 누름 단추보다 앞에 서고, 그림의 나머지는 누름을 지나 보내 칸이
 * 그대로 열린다(`expand-board.css`). 무엇을 고르고 어느 칸을 열지는 `useTilePick`이 갖는다.
 */
'use client';

import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

/** 누른 자리는 칸이 펼쳐지며 사라진다. 빈 자리를 눌러 열었을 때처럼 초점을 칸의 누름 단추에 둔다. */
function focusTile(pressed: HTMLElement) {
  pressed
    .closest('[data-slot="tile-body"]')
    ?.querySelector<HTMLElement>('[data-slot="tile-toggle"]')
    ?.focus({ preventScroll: true });
}

/**
 * `relative`인 줄이나 열 안에 두면 그 자리를 다 덮는다. 마우스와 손가락으로 한 번에 고르는 지름길이라 Tab과 읽기 도구에는 나오지 않는다 — 칸마다 멈출 곳이 열둘씩
 * 늘지 않게 하고, 같은 것은 펼친 칸 안의 단추로 고른다.
 */
export function TilePick({
  onPick,
  className,
  style
}: {
  readonly onPick: () => void;
  readonly className?: string;
  readonly style?: CSSProperties;
}) {
  return (
    <Button
      variant='ghost'
      interaction='quiet'
      aria-hidden
      tabIndex={-1}
      data-slot='tile-pick'
      className={cn(
        'absolute inset-0 h-auto w-auto rounded-nav border-0 p-0 hover:bg-transparent',
        className
      )}
      style={style}
      // 읽기 도구에 없는 자리다. 누른 채 밖으로 나가 놓으면 초점이 여기 남지 않게 한다.
      onMouseLeave={({ currentTarget }) => currentTarget.blur()}
      onClick={({ currentTarget }) => {
        focusTile(currentTarget);
        onPick();
      }}
    />
  );
}
