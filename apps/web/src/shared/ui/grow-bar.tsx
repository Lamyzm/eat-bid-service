/**
 * @module 책임: 막대가 자라고 값이 바뀌면 이어서 늘고 주는 움직임을 그린다. 막대의 폭과 높이를 바꾸지 않고, 다 자란 막대를 틀 안에서 밀어 보일 만큼만
 * 보인다 — 배치를 다시 셈하지 않고 둥근 끝도 찌그러지지 않는다(ADR 0129 결정 5). 색과 틀의 모양은 부르는 쪽이 준다.
 */
'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

import './grow-bar.css';
import { stayGrown } from './stay-grown';

function hidden(share: number): string {
  return `${((1 - share) * 100).toFixed(3)}%`;
}

/** 가로 막대의 채움이다. 부모가 `relative`이고 넘치는 것을 자르는(`overflow-hidden`) 둥근 틀이어야 한다. `share`는 틀 폭을 1로 본 길이다. */
export function RowFill({
  share,
  className
}: {
  readonly share: number;
  readonly className: string;
}) {
  return (
    <span
      aria-hidden
      data-slot='row-fill'
      className={className}
      style={{ translate: `-${hidden(share)}` }}
      onAnimationEnd={stayGrown}
    />
  );
}

/**
 * 세로 막대 하나와 그 위의 글이다. 남은 높이를 다 쓰는 자리에 서고 글이 막대 끝을 따라 오르내린다. 글이 설 높이는 `--over`로 준다. 0이어도 바닥에 2px이
 * 남아 `없음`과 `0`이 다르게 보인다.
 */
export function ColumnBar({
  share,
  className,
  barClassName,
  children
}: {
  readonly share: number;
  readonly className?: string;
  readonly barClassName: string;
  readonly children?: ReactNode;
}) {
  const place = { translate: `0 min(${hidden(share)}, 100% - 0.125rem)` };
  return (
    <span data-slot='column-lane' className={className}>
      <span
        data-slot='column-fill'
        className={cn('rounded-t-badge', barClassName)}
        style={place}
        onAnimationEnd={stayGrown}
      />
      {/* 막대보다 넓은 글이 더 높은 옆 막대에 가리지 않게, 글은 막대와 다른 층에서 같은 만큼 움직인다. */}
      <span data-slot='column-over' style={place} onAnimationEnd={stayGrown}>
        <span>{children}</span>
      </span>
    </span>
  );
}
