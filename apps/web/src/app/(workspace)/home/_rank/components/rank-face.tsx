/** @module 책임: 1위 업체 칸의 기본 모습 — 1위의 이름과 건수, 2위부터의 막대와 내 사업장 — 을 그린다. */
import { formatCount } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { RankedView } from '../utils/present-ranking';
import { RankBar, RankLines } from './rank-bar';

export function RankFace({ view: { first, rows } }: { readonly view: RankedView }) {
  return (
    <>
      <TileNumber size='name'>{first.name}</TileNumber>
      <TileCaption>
        {first.mine ? '내 사업장, ' : null}내가 넣은 공고에서 {formatCount(first.count)}
      </TileCaption>
      <TileFigure>
        <RankLines>
          {rows.map((row) => (
            <RankBar key={row.key} row={row} />
          ))}
        </RankLines>
      </TileFigure>
    </>
  );
}
