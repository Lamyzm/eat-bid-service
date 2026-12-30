/** @module 책임: 접힌 `eatbid 추천` — 지난 1년 내가 넣은 공고에 eatbid 값이었다면 낙찰한 수와 방식마다의 막대 — 을 그린다. */
import type { CSSProperties } from 'react';
import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import { MergedName } from '@/entities/value-method/components/merged-name';
import { selectedSourceOf } from '@/entities/value-method/utils/selected-source';
import { groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { methodBars, selectedWins } from '../utils/present-methods';
import '@/app/(workspace)/work/_components/short-tile.css';
import './value.css';

/** 낮은 칸에서는 기간을 접는다. 기간은 펼친 칸의 설명에도 있다. */
const BASIS = (
  <>
    <span data-slot='value-period'>최근 1년 </span>eatbid 값이었다면 낙찰
  </>
);

export function ValueFace({ response }: { readonly response: MyValueMethodWinsV1Response }) {
  const { methods } = response;
  const won = selectedWins(methods);
  if (won === null)
    return (
      <>
        <TileNumber>–</TileNumber>
        <TileFigure>
          <p data-slot='value-empty'>최근 1년 동안 비교할 공고가 없어요</p>
        </TileFigure>
      </>
    );
  return (
    <>
      <TileNumber unit='건'>{groupDigits(won)}</TileNumber>
      {/* 넓은 창에서 옆으로 비켜난 칸은 설명 줄을 접는다. 이 수가 무엇인지는 늘 보여야 해서 그때는 그림 안에 적는다. 둘 가운데 하나만 보인다. */}
      <TileCaption>{BASIS}</TileCaption>
      <TileFigure>
        <p data-slot='value-basis'>{BASIS}</p>
        <TileList>
          {methodBars(methods, selectedSourceOf(response).sole).map(
            ({ method, name, sole, won: count, ratio }) => (
              <li key={method} data-slot='method-line'>
                <span>
                  <MergedName name={name} sole={sole} />
                </span>
                <i aria-hidden style={{ '--ratio': ratio } as CSSProperties} />
                <b>{count === null ? '–' : groupDigits(count)}</b>
              </li>
            )
          )}
        </TileList>
      </TileFigure>
    </>
  );
}
