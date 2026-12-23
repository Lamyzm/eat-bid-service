/** @module 책임: 전국 개찰 칸의 기본 모습 — 건수, 많은 시도 다섯의 건수, 시도 지도 — 을 그린다. */
import { groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { OpeningsView } from '../utils/present-openings';
import { SidoPicture } from './sido-picture';
import { TopSidos } from './top-sidos';
import './openings.css';

export function OpeningsFace({ view }: { readonly view: OpeningsView }) {
  switch (view.kind) {
    case 'none':
      return (
        <>
          <TileNumber unit='건'>0</TileNumber>
          <TileCaption>2주 안에 예정된 개찰이 없어요</TileCaption>
          <TileFigure>
            <div data-slot='openings-figure'>
              <SidoPicture sidos={[]} />
            </div>
          </TileFigure>
        </>
      );
    case 'day':
      return (
        <>
          <TileNumber unit='건'>{groupDigits(view.total)}</TileNumber>
          <TileFigure>
            <div data-slot='openings-figure'>
              <TopSidos sidos={view.sidos} />
              <SidoPicture sidos={view.sidos} />
            </div>
          </TileFigure>
        </>
      );
  }
}
