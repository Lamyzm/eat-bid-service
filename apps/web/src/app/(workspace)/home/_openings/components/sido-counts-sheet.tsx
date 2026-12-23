/** @module 책임: 오늘 개찰이 없는 날의 자료 판 — 다음 개찰일의 시도마다 공고 수 막대 — 를 그린다. */
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';

import type { OpeningDay } from '../utils/present-openings';

export function SidoCountsSheet({
  openingDay: { dayName, sidos, unknownRegionCount },
  picked
}: {
  readonly openingDay: OpeningDay;
  readonly picked: string | null;
}) {
  return (
    <TileSheet title='지역별 공고 수' description={`결과는 ${dayName} 개찰이 끝나면 나와요`}>
      <ul data-tile-tone='sky' className='text-ink-1'>
        {sidos.map(({ id, name, count, share }) => (
          <SidoBar key={id} name={name} count={count} share={share} picked={id === picked} />
        ))}
        {unknownRegionCount === 0 ? null : (
          <SidoBar name='지역 모름' count={unknownRegionCount} share={null} picked={false} />
        )}
      </ul>
    </TileSheet>
  );
}

function SidoBar({
  name,
  count,
  share,
  picked
}: {
  readonly name: string;
  readonly count: number;
  /** 가장 많은 시도를 1로 본 막대 길이다. 지역을 모르는 공고는 견줄 시도가 아니라 막대를 그리지 않는다. */
  readonly share: number | null;
  readonly picked: boolean;
}) {
  return (
    <li
      aria-current={picked || undefined}
      className={cn(
        'grid grid-cols-[5rem_minmax(0,1fr)_4.5rem] items-center gap-3 border-b border-line px-2.5 py-2.5 text-control last:border-0',
        picked && 'bg-brand-weak'
      )}
    >
      <span className='truncate font-bold'>{name}</span>
      <span aria-hidden>
        {share === null ? null : (
          <span
            className='block h-3.5 rounded-badge bg-tile-mark/45'
            style={{ width: `${share * 100}%` }}
          />
        )}
      </span>
      <span className='text-right font-bold tabular-nums'>{formatCount(count)}</span>
    </li>
  );
}
