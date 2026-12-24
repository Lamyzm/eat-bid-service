/** @module 책임: 접힌 `eatbid 추천` — 지난 1년 내가 넣은 공고에 eatbid 값이었다면 낙찰한 수와 방식마다의 막대 — 을 그린다. */
import type { CSSProperties } from 'react';
import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { methodBars, selectedWins } from '../utils/present-methods';
import '@/app/(workspace)/work/_components/short-tile.css';
import './value.css';

export function ValueFace({ methods }: Pick<MyValueMethodWinsV1Response, 'methods'>) {
  const won = selectedWins(methods);
  if (won === null)
    return (
      <>
        <TileNumber>–</TileNumber>
        <TileFigure>
          <p data-slot='value-empty'>지난 1년 견줄 공고가 없어요</p>
        </TileFigure>
      </>
    );
  return (
    <>
      <TileNumber unit='건'>
        <span className='sr-only'>지난 1년 eatbid 값이었다면 낙찰 </span>
        {groupDigits(won)}
      </TileNumber>
      <TileFigure>
        <TileList>
          {methodBars(methods).map(({ method, name, won: count, ratio }) => (
            <li key={method} data-slot='method-line'>
              <span>{name}</span>
              <i aria-hidden style={{ '--ratio': ratio } as CSSProperties} />
              <b>{count === null ? '–' : groupDigits(count)}</b>
            </li>
          ))}
        </TileList>
      </TileFigure>
    </>
  );
}
