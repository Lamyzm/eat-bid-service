/** @module 책임: 첫 칸의 큰 글 — 남은 시간, 지난 시간, 유찰 — 을 길이에 맞는 크기로 그린다. 접힌 칸과 펼친 칸이 같은 글을 쓰고, 고른 사업장의 값이 함께 서는 접힌 칸에서는 줄어든다. */
import { Fragment } from 'react';

import { cn } from '@/shared/lib/cn';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { Progress } from '../utils/progress';

export function ProgressNumber({
  main,
  quiet = false
}: {
  readonly main: Progress['main'];
  /** 칸의 주인공이 고른 사업장의 값이라 시간은 작게 선다. */
  readonly quiet?: boolean;
}) {
  return (
    <div className={cn(quiet && '[&>[data-slot=tile-number]]:text-stat-name')}>
      <Main main={main} />
    </div>
  );
}

function Main({ main }: { readonly main: Progress['main'] }) {
  if (main.kind === 'word')
    return <TileNumber size={main.text.length <= 2 ? 'hero' : 'lead'}>{main.text}</TileNumber>;
  const [first, second] = main.parts;
  if (first === undefined) return null;
  if (second === undefined)
    return (
      <TileNumber size='hero' unit={first.unit}>
        {first.amount}
      </TileNumber>
    );
  return (
    <TileNumber size='lead'>
      {main.parts.map(({ amount, unit }, index) => (
        <Fragment key={unit}>
          {index === 0 ? null : ' '}
          {amount}
          <small>{unit}</small>
        </Fragment>
      ))}
    </TileNumber>
  );
}
