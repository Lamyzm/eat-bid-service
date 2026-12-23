/** @module 책임: `다음 개찰까지`의 펼친 모습 — 큰 다이얼과 다음 개찰을 기다리는 공고 목록 — 을 그린다. */
import { formatValuePercent } from '@/shared/lib/number-format';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { WAITING_NOTICES } from '../utils/openings';
import { OpeningDial } from './opening-dial';

const BUSINESSES = ['새봄푸드', '푸른솔축산'] as const;

export default function ClockFull() {
  return (
    <TileFull>
      <TileSide>
        <OpeningDial />
      </TileSide>
      <TileSheet title='11:00 개찰 23건' description='18분 뒤에 개찰해요'>
        <ul>
          {WAITING_NOTICES.map(({ school, item, firms, bids }) => (
            <SheetRow
              key={school}
              name={school}
              value={bids.map(formatValuePercent).join('  ')}
              detail={
                <>
                  <span>{item}</span>
                  <span>참여 {firms}곳</span>
                  <span>{BUSINESSES.slice(0, bids.length).join(', ')}</span>
                </>
              }
            />
          ))}
        </ul>
      </TileSheet>
    </TileFull>
  );
}
