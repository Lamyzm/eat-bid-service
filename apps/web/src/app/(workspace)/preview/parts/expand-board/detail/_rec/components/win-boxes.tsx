/** @module 책임: 내 값과 값 방식 셋의 낙찰 건수를 같은 폭의 상자 넷으로 견주어 그린다. 내 상자만 옅은 파랑이다. */
import { cn } from '@/shared/lib/cn';

import { MODEL_WINS } from '../utils/model-wins';

export function WinBoxes() {
  return (
    <ul className='flex max-h-24 min-h-0 flex-1 gap-1.5 text-center tabular-nums'>
      {MODEL_WINS.map(({ key, name, wins, mine }) => (
        <li
          key={key}
          data-tile-tone={mine ? 'sky' : undefined}
          className={cn(
            'grid min-w-0 content-center overflow-hidden rounded-control text-tile-ink',
            mine ? 'flex-[1.6] bg-tile-ground' : 'flex-1 bg-tile-track'
          )}
        >
          <strong className='text-title leading-tight font-extrabold'>{wins}</strong>
          <span className='truncate px-1 text-table font-semibold'>{name}</span>
        </li>
      ))}
    </ul>
  );
}
