/** @module 책임: 1위 업체 칸의 기본 모습 — 1위의 이름과 건수, 그 아래 세 업체의 막대 — 을 그린다. 내 순위와 오늘 전국 순위가 같은 모습에 선다. */
import { ChangedText } from '@/shared/ui/changed-text';
import {
  TileBeside,
  TileCaption,
  TileFigure,
  TileNumber
} from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import type { RankRow } from '../utils/present-ranking';
import { RankLines } from './rank-bar';

export function RankFace({
  first,
  caption,
  rows,
  onPick
}: {
  /** 1위의 이름이다. */
  readonly first: string;
  readonly caption: string;
  readonly rows: readonly RankRow[];
  /** 막대를 누른 업체다. 펼칠 것이 없는 칸은 주지 않는다. */
  readonly onPick?: (firmId: string) => void;
}) {
  return (
    <TileBeside
      figure={
        <TileFigure>
          <RankLines rows={rows} onPick={onPick} />
        </TileFigure>
      }
    >
      <TileNumber size='name'>
        <ChangedText>{first}</ChangedText>
      </TileNumber>
      <TileCaption>
        <FlowText>{caption}</FlowText>
      </TileCaption>
    </TileBeside>
  );
}
