/** @module 책임: `이 학교 최다 낙찰` 칸의 기본 모습(업체 이름과 다음 업체 막대)을 그린다. */
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BarRow } from '@/app/(workspace)/preview/parts/expand-board/_components/bar-row';
import { OTHER_FIRMS, TOP_FIRM } from '../utils/school-winners';
import { FirmsFrame } from './firms-frame';

export function FirmsTile() {
  return (
    <FirmsFrame id='firms' title='이 학교 최다 낙찰' tone='amber'>
      <TileNumber size='name'>{TOP_FIRM.name}</TileNumber>
      <TileCaption>육류 17건 중 {TOP_FIRM.wins}건</TileCaption>
      <TileFigure>
        <TileList>
          {OTHER_FIRMS.map(({ name, wins }) => (
            <BarRow key={name} label={name} value={`${wins}건`} ratio={wins / TOP_FIRM.wins} />
          ))}
        </TileList>
      </TileFigure>
    </FirmsFrame>
  );
}
