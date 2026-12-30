/** @module 책임: 1위 업체 칸의 기본 모습 — 1위의 이름과 건수, 2위부터의 막대와 내 사업장 — 을 그린다. */
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';
import { ChangedText } from '@/shared/ui/changed-text';

import { firstCaption, type RankedView } from '../utils/present-ranking';
import { RankLines } from './rank-bar';

export function RankFace({
  view: { first, rows },
  onPick
}: {
  readonly view: RankedView;
  readonly onPick: (firmId: string) => void;
}) {
  return (
    <>
      <TileNumber size='name'>
        <ChangedText>{first.name}</ChangedText>
      </TileNumber>
      <TileCaption>
        <FlowText>{firstCaption(first)}</FlowText>
      </TileCaption>
      <TileFigure>
        <RankLines rows={rows} onPick={onPick} />
      </TileFigure>
    </>
  );
}
