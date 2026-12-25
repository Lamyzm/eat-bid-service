/**
 * @module 책임: `eaT에서 열기` 단추의 모습을 자리(카드, 상세 머리, 목록 줄)와 누르면 할 일에 맞춰 그린다. 할 일이 바뀌어도 폭과 높이는 그대로다.
 */
import { cn } from '@/shared/lib/cn';
import { Button, type ButtonProps } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import type { OpenWay } from '../utils/open-way';

export type OpenButtonPlace = 'card' | 'head' | 'row';

const SHAPE = {
  card: 'w-full flex-none',
  head: 'h-11 w-28.5 px-0 font-bold',
  row: 'w-full justify-end bg-transparent px-1 text-ink-3 hover:bg-transparent hover:text-ink-1 aria-expanded:bg-transparent'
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

function Words({ way, opening }: { readonly way: OpenWay['kind']; readonly opening: boolean }) {
  if (opening) return '여는 중';
  return way === 'number' ? '공고번호 복사' : 'eaT에서 열기';
}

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
  const RowIcon = ROW_ICON[way];
  const strong = place === 'head' && TONE[way] === 'default';
  return (
    <Button
      {...props}
      data-slot='open-in-eat'
      data-way={way}
      aria-busy={opening || undefined}
      variant={place === 'row' ? 'ghost' : TONE[way]}
      size={SIZE[place]}
      className={cn(SHAPE[place], strong && 'bg-ink-1 text-panel hover:bg-ink-2')}
    >
      {place === 'row' ? (
        <>
          <span data-slot='open-in-eat-words'>
            <Words way={way} opening={opening} />
          </span>
          <RowIcon aria-hidden />
        </>
      ) : (
        <span className='grid'>
          <Words way={way} opening={opening} />
          {way === 'install' && !opening ? (
            <span className='text-table leading-4 font-medium text-ink-2'>확장 필요</span>
          ) : null}
        </span>
      )}
    </Button>
  );
}
