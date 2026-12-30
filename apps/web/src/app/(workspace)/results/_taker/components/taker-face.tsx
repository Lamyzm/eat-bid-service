/** @module 책임: `가장 많이 낙찰받은 업체` 칸의 접은 모습 — 1위의 이름과 건수, 2위부터의 막대와 내 사업장 — 을 그린다. */
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/results/_components/read-face';
import { firstCaption, type RankView } from '../utils/present-ranking';
import { RankBar, RankLines } from './rank-bar';

export function TakerFace({
  view,
  onPick
}: {
  readonly view: RankView;
  readonly onPick: (firmId: string) => void;
}) {
  if (view.kind === 'unranked')
    return <EmptyFace>이 기간에 낙찰 업체가 나온 공고가 없어요</EmptyFace>;
  return (
    <>
      <TileNumber size='name'>{view.first.name}</TileNumber>
      <TileCaption>{firstCaption(view.first)}</TileCaption>
      <TileFigure>
        <RankLines>
          {view.rows.map((row) => (
            <RankBar key={row.key} row={row} onPick={onPick} />
          ))}
        </RankLines>
      </TileFigure>
    </>
  );
}
