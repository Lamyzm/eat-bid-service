/** @module 책임: 많은 시도 다섯의 이름과 건수를 그린다. 지도 옆에 세울 폭과 높이가 있을 때만 보인다(`openings.css`). */
import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';

import { topSidos, type SidoCount } from '../utils/present-openings';

export function TopSidos({ sidos }: { readonly sidos: readonly SidoCount[] }) {
  return (
    <ul data-slot='openings-top' className='text-label font-semibold tabular-nums'>
      {topSidos(sidos).map(({ id, name, count }) => (
        <li
          key={id}
          className='flex justify-between gap-3 border-b border-tile-line py-1 last:border-0'
        >
          <span className='truncate'>{name}</span>
          <span className='font-extrabold'>
            <FlowText>{groupDigits(count)}</FlowText>
            <span className='sr-only'>건</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
