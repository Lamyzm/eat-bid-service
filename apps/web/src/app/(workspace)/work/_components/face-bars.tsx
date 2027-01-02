/** @module 책임: 접힌 칸에 이름과 건수를 막대 안에 적은 줄을 세운다. 칸 높이에 들어가는 줄까지만 보인다. */
import type { CSSProperties } from 'react';

import { TileList } from '@/shared/ui/expand-board/tile-face';

import './face-bars.css';

export interface FaceBar {
  readonly key: string;
  readonly name: string;
  readonly count: string;
  /** 가장 긴 막대를 1로 본 길이다. */
  readonly ratio: number;
  /** 지금 고르지 않은 줄이다. 옅게 그린다. */
  readonly isOff?: boolean;
}

export function FaceBars({ bars }: { readonly bars: readonly FaceBar[] }) {
  return (
    <TileList>
      {bars.map(({ key, name, count, ratio, isOff }) => (
        <li key={key} data-slot='face-bar' data-off={isOff || undefined}>
          <i aria-hidden style={{ '--ratio': ratio } as CSSProperties} />
          <span>{name}</span>
          <b>{count}</b>
        </li>
      ))}
    </TileList>
  );
}
