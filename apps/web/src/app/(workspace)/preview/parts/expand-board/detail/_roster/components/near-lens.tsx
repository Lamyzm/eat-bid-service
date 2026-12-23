/**
 * @module 책임: 낙찰 값과 내 값, eatbid 추천이 얼마나 가까운지 돋보기 안의 한 줄에 놓아 그린다. 원은 자리에 맞춰 줄고 글자는 제 크기를 지킨다. 좁은
 * 돋보기(`compact`)는 이름표가 겹치지 않게 eatbid 이름표를 뺀다 — 점과 읽기 도구 이름에는 남는다.
 */
import { cn } from '@/shared/lib/cn';
import { formatValuePercent } from '@/shared/lib/number-format';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';

import { NEAR_VALUES, type NearKey } from '../utils/roster-sample';

interface Spot {
  readonly left: string;
  /** 이름표가 선 위아래 어느 쪽에 서는지다. */
  readonly label: string;
  /** 점의 뜻 색이다. 낙찰은 칸 색과 상관없이 늘 같은 호박이라 없다. */
  readonly tone?: TileTone;
}

const SPOT: Readonly<Record<NearKey, Spot>> = {
  won: { left: '30%', label: 'bottom-[56%]' },
  mine: { left: '62%', label: 'top-[56%]', tone: 'sky' },
  eatbid: { left: '66%', label: 'bottom-[56%]', tone: 'teal' }
};

export function NearLens({ compact = false }: { readonly compact?: boolean }) {
  return (
    <div
      className={cn(
        'grid min-h-0 w-full flex-1 place-items-center [container-type:size]',
        compact && 'max-h-52'
      )}
    >
      <div
        role='img'
        aria-label={NEAR_VALUES.map(
          ({ name, value }) => `${name} ${formatValuePercent(value)}`
        ).join(', ')}
        className='relative size-[min(100cqw,100cqh)] rounded-full border-6 border-tile-track bg-panel text-center text-table leading-snug font-bold tabular-nums'
      >
        <span className='absolute inset-x-[4%] top-1/2 h-0.5 -translate-y-1/2 bg-line-2' />
        {NEAR_VALUES.map(({ key, name, value }) => {
          const { left, label, tone } = SPOT[key];
          return (
            <span
              key={key}
              data-tile-tone={tone}
              className='absolute inset-y-0 w-0'
              style={{ left }}
            >
              <span
                className={cn(
                  'absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-panel',
                  tone === undefined ? 'bg-tile-won' : 'bg-tile-mark'
                )}
              />
              {compact && key === 'eatbid' ? null : (
                <span className={cn('absolute -translate-x-1/2 whitespace-nowrap', label)}>
                  <span className='block text-ink-1'>{name}</span>
                  <span className='block text-ink-2'>{formatValuePercent(value)}</span>
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
