/** @module 책임: 펼친 시계의 구슬 색이 무슨 뜻인지 말하는 범례다. */
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import { LEGEND_BEADS } from './dial-face';

export function DialLegend() {
  return (
    // 자리가 낮은 휴대폰에서는 다이얼에 높이를 다 준다. 거기서 한 줄을 더 쓰면 시각 글이 구슬에 닿는다.
    <div className='[@container_tile-side_(height<22rem)]:hidden'>
      <TileLegend>
        {LEGEND_BEADS.map(({ name, className }) => (
          <LegendMark key={name} className={`rounded-full ${className}`}>
            {name}
          </LegendMark>
        ))}
      </TileLegend>
    </div>
  );
}
