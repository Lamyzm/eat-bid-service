/** @module 책임: 공고 하나의 내 값·eatbid 값·낙찰값을 하한에서 떨어진 자리의 점으로 짧은 선 위에 그린다. 같은 숫자가 옆 열에 있어 읽기 도구에는 숨긴다. */
import { cn } from '@/shared/lib/cn';

import type { ComparedAuction } from '../utils/compared-auction';
import { FLOOR_PLACE, floorTrack, type TrackDot } from '../utils/floor-track';

const TONE: Readonly<Record<TrackDot['tone'], { readonly dot: string; readonly ring: string }>> = {
  mine: { dot: 'bg-brand-strong', ring: 'border-brand-strong' },
  winning: { dot: 'bg-tile-won', ring: 'border-tile-won' },
  eatbid: { dot: 'bg-(--eb-tile-teal-mark)', ring: 'border-(--eb-tile-teal-mark)' }
};

export function FloorTrackLine({
  auction,
  placeOf
}: {
  readonly auction: ComparedAuction;
  /** 0~1의 자리를 자 안의 길이로 옮긴다. 열 머리의 `하한`과 같은 셈이어야 한다. */
  readonly placeOf: (place: number) => string;
}) {
  const track = floorTrack(auction);
  return (
    <>
      <span className='absolute inset-x-(--track-edge) top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-line' />
      {track === null ? null : (
        <>
          {track.room === null ? null : (
            <span
              data-tile-tone='amber'
              className='absolute top-1/2 h-3.5 min-w-0.75 -translate-y-1/2 bg-tile-track'
              style={{
                left: placeOf(FLOOR_PLACE),
                width: `calc((100% - 2 * var(--track-edge)) * ${track.room.toFixed(4)})`
              }}
            />
          )}
          <span
            className='absolute top-1/2 h-5.5 w-0.5 -translate-1/2 bg-ink-3'
            style={{ left: placeOf(FLOOR_PLACE) }}
          />
          {track.dots.map(({ tone, place, isBelowFloor }) => (
            <span
              key={tone}
              className={cn(
                'absolute top-1/2 size-3.25 -translate-1/2 rounded-full border-2',
                isBelowFloor ? cn('bg-panel', TONE[tone].ring) : cn('border-panel', TONE[tone].dot)
              )}
              style={{ left: placeOf(place) }}
            />
          ))}
        </>
      )}
    </>
  );
}
