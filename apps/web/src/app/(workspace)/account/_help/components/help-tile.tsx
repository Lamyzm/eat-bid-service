/** @module 책임: 도움말 칸을 판에 놓는다 — 주제 이름 목록, 펼친 내용 미리 받기. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile } from '@/shared/ui/expand-board/lazy-tile';
import { TileFigure, TileList } from '@/shared/ui/expand-board/tile-face';

import { HELP_TOPICS } from '../utils/topics';
import { HELP_TILE } from '../utils/tile';

const HelpFull = lazyFull(() => import('./help-full'));

export function HelpTile() {
  return (
    <LazyTile {...HELP_TILE} full={HelpFull}>
      <TileFigure>
        <TileList>
          {HELP_TOPICS.map(({ id, title }) => (
            <li
              key={id}
              style={{ height: `clamp(2.125rem, calc(100cqh / ${HELP_TOPICS.length}), 3.25rem)` }}
              className='flex items-center border-t border-tile-line text-control font-semibold first:border-t-0'
            >
              <span className='truncate'>{title}</span>
            </li>
          ))}
        </TileList>
      </TileFigure>
    </LazyTile>
  );
}
