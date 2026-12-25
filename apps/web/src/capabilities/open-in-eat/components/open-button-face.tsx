/**
 * @module 책임: `eaT에서 열기` 단추의 모습을 자리(카드, 상세 머리, 목록 줄)와 누르면 할 일에 맞춰 그린다. 할 일이 바뀌어도 폭과 높이는 그대로다.
 */
import { cn } from '@/shared/lib/cn';
import { Button, type ButtonProps } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { NEEDS_EXTENSION, openWordsOf } from '../utils/open-label';
import type { OpenWay } from '../utils/open-way';

export type OpenButtonPlace = 'card' | 'head' | 'row';

const SHAPE = {
  card: 'w-full flex-none',
  head: 'h-11 w-28.5 px-0 font-bold',
  // 표의 칸이 밖으로 나간 고리를 자르므로 안쪽에 그린다.
  row: 'w-full justify-end bg-transparent px-1 text-ink-3 hover:bg-transparent hover:text-ink-1 focus-visible:-outline-offset-2 aria-expanded:bg-transparent'
} as const satisfies Record<OpenButtonPlace, string>;

const SIZE = { card: 'cta', head: 'cta', row: 'chip' } as const;

/** `front`는 확장이 있을 때와 같은 모습이다. 누르면 eaT가 열리는 것은 같다. */
const TONE = {
  notice: 'default',
  front: 'default',
  install: 'chip-brand',
  number: 'neutral'
} as const satisfies Record<OpenWay['kind'], ButtonProps['variant']>;

const ROW_ICON = {
  notice: Icons.externalLink,
  front: Icons.externalLink,
  install: Icons.extension,
  number: Icons.copy
} as const satisfies Record<OpenWay['kind'], typeof Icons.copy>;

/** 올리거나 말풍선을 연 동안의 바탕이다. `chip-brand`의 진한 바탕은 그 위 글자의 대비가 4.5:1에 못 미친다. */
const INSTALL_HELD = 'hover:bg-brand-weak-2/75 aria-expanded:bg-brand-weak-2/75';
/** 이 크기들의 초점 고리는 선 모양이 빠져 보이지 않는다. 단추 재료를 고칠 때(#1414) 함께 뺀다. */
export const FOCUS_RING = 'focus-visible:outline-solid';

export function OpenButtonFace({
  place,
  way,
  opening,
  ...props
}: Omit<ButtonProps, 'children' | 'variant' | 'size' | 'className'> & {
  readonly place: OpenButtonPlace;
  readonly way: OpenWay['kind'];
  readonly opening: boolean;
}) {
  const RowIcon = opening ? Icons.spinner : ROW_ICON[way];
  const words = openWordsOf(way, opening);
  const strong = place === 'head' && TONE[way] === 'default';
  return (
    <Button
      {...props}
      data-slot='open-in-eat'
      data-way={way}
      aria-busy={opening || undefined}
      variant={place === 'row' ? 'ghost' : TONE[way]}
      size={SIZE[place]}
      className={cn(
        FOCUS_RING,
        SHAPE[place],
        strong && 'bg-ink-1 text-panel hover:bg-ink-2',
        place !== 'row' && way === 'install' && INSTALL_HELD
      )}
    >
      {place === 'row' ? (
        <>
          <span data-slot='open-in-eat-words'>{words}</span>
          <RowIcon aria-hidden className={opening ? 'animate-spin' : undefined} />
        </>
      ) : (
        <span className='grid'>
          {words}
          {way === 'install' && !opening ? (
            <span className='text-table leading-4 font-medium text-ink-2'>{NEEDS_EXTENSION}</span>
          ) : null}
        </span>
      )}
    </Button>
  );
}
