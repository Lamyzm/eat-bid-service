/** @module 책임: `아깝게 낙찰받지 못한 공고` 칸의 접은 모습 — 건수와 점 그림 — 을 그린다. */
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/results/_components/read-face';
import type { NearView } from '../utils/present-near';
import type { AxisUnit } from '../utils/scatter';
import { NearPlot } from './near-plot';

export function NearFace({ view, unit }: { readonly view: NearView; readonly unit: AxisUnit }) {
  if (view.kind === 'empty') return <EmptyFace>이 기간에 넣은 공고가 없어요</EmptyFace>;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(view.within)}</TileNumber>
      <TileCaption>
        낙찰값과 0.1%p 이내
        {view.shownRecent === null
          ? null
          : `, 그림에는 최근 ${formatCount(view.shownRecent)}만 담았어요`}
      </TileCaption>
      <TileFigure>
        {view.rows.length === 0 ? null : (
          <NearPlot rows={view.rows} closest={view.closest} unit={unit} />
        )}
      </TileFigure>
    </>
  );
}
