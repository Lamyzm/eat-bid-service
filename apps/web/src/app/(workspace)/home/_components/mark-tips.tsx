/**
 * @module 책임: 값 자에서 손이 짚은 점의 이름과 값을 말풍선으로 보인다. 점이 작고 서로 붙어 있어 점마다 누름 자리를 두지 않고, 자 하나가 손의 자리를 받아 가장
 * 가까운 점을 고른다. 겹친 점은 함께 말한다. 같은 이름과 값이 글에도 있으므로 자는 읽기 도구에서 숨긴다.
 */
'use client';

import { type CSSProperties, type PointerEvent, type ReactNode, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';
import { Tooltip, TooltipContent } from '@/shared/ui/tooltip';

/** 이보다 멀리 짚으면 말풍선을 띄우지 않는다(px). */
const REACH = 24;
/** 점 반지름 안쪽으로 겹친 점은 눈으로 나눌 수 없어 함께 말한다(px). */
const OVERLAP = 6;

interface Pointed {
  readonly anchor: Element;
  readonly tips: readonly string[];
}

function centerOf(element: Element): number {
  const { left, width } = element.getBoundingClientRect();
  return left + width / 2;
}

function pointedAt(ruler: Element, x: number): Pointed | null {
  const marks = [...ruler.querySelectorAll<HTMLElement>('[data-tip]')]
    .map((element) => ({ element, center: centerOf(element) }))
    .toSorted((left, right) => Math.abs(left.center - x) - Math.abs(right.center - x));
  const [nearest] = marks;
  if (nearest === undefined || Math.abs(nearest.center - x) > REACH) return null;
  return {
    anchor: nearest.element,
    tips: marks
      .filter(({ center }) => Math.abs(center - nearest.center) <= OVERLAP)
      .toSorted((left, right) => left.center - right.center)
      .flatMap(({ element }) => element.dataset.tip ?? [])
  };
}

export function MarkTips({
  mouseOnly = false,
  className,
  children
}: {
  /** 자를 품은 줄이 누르면 펴지는 단추다. 손가락으로 누른 것은 줄이 받고 말풍선은 마우스에만 띄운다. */
  readonly mouseOnly?: boolean;
  readonly className: string;
  readonly children: ReactNode;
}) {
  const [pointed, setPointed] = useState<Pointed | null>(null);
  const point = (event: PointerEvent<HTMLElement>) => {
    if (mouseOnly && event.pointerType !== 'mouse') return;
    const next = pointedAt(event.currentTarget, event.clientX);
    setPointed((now) => (now?.anchor === next?.anchor ? now : next));
  };
  const close = () => setPointed(null);
  return (
    // 줄 단추 안에도 서므로 글 요소(`span`)로 둔다.
    <span
      aria-hidden
      className={cn('block', className)}
      onPointerMove={point}
      onPointerDown={point}
      onPointerCancel={close}
      // 손가락은 떼는 순간 자를 벗어난 것이 된다. 그때 닫으면 읽을 틈이 없어, 다른 곳을 누를 때 닫는다.
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') close();
      }}
    >
      {children}
      {pointed === null ? null : (
        <Tooltip open onOpenChange={close}>
          <TooltipContent
            anchor={pointed.anchor}
            sideOffset={8}
            className='pointer-events-none grid gap-0.5 tabular-nums'
          >
            {/* 같은 자리의 두 공고가 같은 글을 가질 수 있어 차례를 섞는다. */}
            {pointed.tips.map((tip, order) => (
              <span key={`${order} ${tip}`}>{tip}</span>
            ))}
          </TooltipContent>
        </Tooltip>
      )}
    </span>
  );
}

/** 자 위의 점이나 선 하나다. */
export function Mark({
  tip,
  tone,
  className,
  style
}: {
  readonly tip: string;
  /** 칸과 다른 뜻 색으로 칠할 때 준다. */
  readonly tone?: TileTone;
  readonly className: string;
  readonly style?: CSSProperties;
}) {
  return (
    <span
      data-tip={tip}
      data-tile-tone={tone}
      className={cn('absolute', className)}
      style={style}
    />
  );
}
