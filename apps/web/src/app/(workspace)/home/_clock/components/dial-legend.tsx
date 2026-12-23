/** @module 책임: 펼친 시계의 구슬 모양이 무슨 뜻인지 말하는 범례다. 모양이 한 가지뿐인 날(내일 개찰)에는 가릴 것이 없어 나오지 않는다. */
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import { HOUR_STATE_LABEL, type DialHour, type HourState } from '../utils/opening-clock';
import { LEGEND_BEAD } from './opening-dial';

const STATES: readonly HourState[] = ['resulted', 'awaiting', 'before'];

export function DialLegend({ hours }: { readonly hours: readonly DialHour[] }) {
  const shown = STATES.filter((state) => hours.some((entry) => entry.state === state));
  if (shown.length < 2) return null;
  return (
    // 자리가 낮은 휴대폰에서는 다이얼에 높이를 다 준다. 거기서 한 줄을 더 쓰면 시각 글이 구슬에 닿는다.
    <div className='[@container_tile-side_(height<22rem)]:hidden'>
      <TileLegend>
        {shown.map((state) => (
          <LegendMark key={state} className={`rounded-full ${LEGEND_BEAD[state]}`}>
            {HOUR_STATE_LABEL[state]}
          </LegendMark>
        ))}
      </TileLegend>
    </div>
  );
}
