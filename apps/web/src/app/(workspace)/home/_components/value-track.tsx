/**
 * @module 책임: 공고 하나의 하한·실제 낙찰·내 값·eatbid 값을 짧은 가로 줄 위에 점과 선으로 놓고, 그 색이 무엇인지 말하는 범례를 그린다. 값의 숫자는 줄
 * 위의 글이 말하므로 그림은 읽기 도구에서 숨긴다.
 */
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import type { ValueTrack } from '../_utils/value-track';

export function ValueTrackLine({ track }: { readonly track: ValueTrack }) {
  return (
    <span
      aria-hidden
      data-slot='value-track'
      className='relative mt-1.5 block h-6.5 overflow-hidden rounded-row bg-brand-weak'
    >
      {track.floor === null ? null : (
        <span
          className='absolute inset-y-0 left-0 bg-line-2'
          style={{ width: `${track.floor}%` }}
        />
      )}
      <span
        className='absolute inset-y-0 w-1 -translate-x-1/2 bg-tile-won'
        style={{ left: `${track.winning}%` }}
      />
      {track.eatbid.map((place) => (
        <span
          key={place}
          data-tile-tone='teal'
          className='absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 border-panel bg-tile-mark'
          style={{ left: `${place}%` }}
        />
      ))}
      {[...new Set(track.mine)].map((place) => (
        <span
          key={place}
          className='absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 border-panel bg-brand-strong'
          style={{ left: `${place}%` }}
        />
      ))}
    </span>
  );
}

export function ValueTrackLegend() {
  return (
    <TileLegend>
      <LegendMark className='bg-line-2'>하한미달</LegendMark>
      <LegendMark className='bg-tile-won'>실제 낙찰</LegendMark>
      <LegendMark className='rounded-full bg-brand-strong'>내 값</LegendMark>
      <LegendMark tone='teal' className='rounded-full bg-tile-mark'>
        eatbid 값
      </LegendMark>
    </TileLegend>
  );
}
