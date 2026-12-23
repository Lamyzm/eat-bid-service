/** @module 책임: 내 순위 칸의 펼친 모습 — 큰 돋보기와 순위 차례의 명단 — 을 그린다. */
import { formatValuePercent } from '@/shared/lib/number-format';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { ROSTER } from '../utils/roster-sample';
import { NearLens } from './near-lens';

export default function RosterFull() {
  return (
    <TileFull>
      <TileSide>
        <NearLens />
      </TileSide>
      <TileSheet title='명단' description={`${ROSTER.length}곳`}>
        <ol>
          {ROSTER.map(({ rank, name, value, mine }) => (
            <SheetRow
              key={rank}
              name={`${rank}위 ${name}`}
              value={formatValuePercent(value)}
              detail={mine ? <span className='text-brand-strong'>내 사업장</span> : null}
            />
          ))}
        </ol>
      </TileSheet>
    </TileFull>
  );
}
