/** @module 책임: 시도를 지리 차례의 격자에 놓고 개찰 건수를 진하기로 보이는 그림을 그린다. 기본 칸에서는 그림만, 펼친 칸에서는 누를 수 있는 단추다. */
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { REGIONS, regionWeight } from '../utils/regions';

const STEP = 46;

export function RegionPicture() {
  return (
    <svg
      viewBox={`0 0 ${4 * STEP - 5} ${5 * STEP - 5}`}
      preserveAspectRatio='xMaxYMax meet'
      aria-hidden
      className='size-full min-h-0'
    >
      {REGIONS.map((region) => (
        <rect
          key={region.name}
          x={region.column * STEP}
          y={region.row * STEP}
          width={STEP - 5}
          height={STEP - 5}
          rx='10'
          className='fill-tile-mark'
          opacity={regionWeight(region)}
        />
      ))}
    </svg>
  );
}

export function RegionPicker({
  picked,
  onPick
}: {
  readonly picked: string | null;
  readonly onPick: (region: string | null) => void;
}) {
  return (
    <div
      role='group'
      aria-label='지역 고르기'
      className='grid min-h-0 flex-1 auto-rows-fr grid-cols-4 gap-1.5'
    >
      {REGIONS.map((region) => {
        const isPicked = picked === region.name;
        return (
          <Button
            key={region.name}
            variant='ghost'
            aria-pressed={isPicked}
            aria-label={`${region.name} ${region.count}건`}
            onClick={() => onPick(isPicked ? null : region.name)}
            style={{ gridColumn: region.column + 1, gridRow: region.row + 1 }}
            className={cn(
              'flex h-full min-h-0 w-full flex-col justify-center gap-0 rounded-control px-1 text-label leading-tight text-tile-ink tabular-nums',
              isPicked
                ? 'bg-panel outline-2 -outline-offset-2 outline-tile-mark outline-solid'
                : 'bg-tile-track'
            )}
          >
            <span className='font-semibold'>{region.name}</span>
            <span className='font-extrabold'>{region.count}</span>
          </Button>
        );
      })}
    </div>
  );
}
