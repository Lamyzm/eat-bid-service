/** @module 책임: 1위 업체 칸의 기본 모습 — 1위의 이름과 건수, 2위부터의 막대와 내 사업장 — 을 그린다. */
import { formatCount } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import type { RankView } from '../utils/present-ranking';
import { GhostRankBars, RankBar, RankLines } from './rank-bar';

export function RankFace({ view }: { readonly view: RankView }) {
  switch (view.kind) {
    case 'no-business':
      return <EmptyRank>사업장을 추가하면 나와요</EmptyRank>;
    case 'no-entries':
      return <EmptyRank>넣은 공고가 개찰되면 나와요</EmptyRank>;
    case 'ranked':
      return (
        <>
          <TileNumber size='name'>{view.first.name}</TileNumber>
          <TileCaption>
            {view.first.mine ? '내 사업장, ' : null}내가 넣은 공고에서{' '}
            {formatCount(view.first.count)}
          </TileCaption>
          <TileFigure>
            <RankLines>
              {view.rows.map((row) => (
                <RankBar key={row.key} row={row} />
              ))}
            </RankLines>
          </TileFigure>
        </>
      );
  }
}

function EmptyRank({ children }: { readonly children: string }) {
  return (
    <>
      <EmptyFace>{children}</EmptyFace>
      <TileFigure>
        <GhostRankBars />
      </TileFigure>
    </>
  );
}
