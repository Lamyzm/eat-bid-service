/**
 * @module 책임: 공고 하나의 하한·실제 낙찰·내 값·eatbid 값을 짧은 가로 줄 위에 점과 선으로 놓고, 그 색이 무엇인지 말하는 범례를 그린다. 값의 숫자는 줄
 * 위의 글이 말한다.
 */
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import type { TrackMark, TrackTone } from '../_utils/value-track';
import { Mark, MarkTips } from './mark-tips';

const DOT = 'top-1/2 size-3 -translate-1/2 rounded-full border-2 border-panel';
const MARK: Readonly<Record<TrackTone, string>> = {
  // 하한은 회색 자리의 오른쪽 끝이 말한다. 짚을 자리만 있다.
  floor: 'inset-y-0 w-px',
  winning: 'inset-y-0 w-1 -translate-x-1/2 bg-tile-won',
  eatbid: `${DOT} bg-tile-mark`,
  mine: `${DOT} bg-brand-strong`
};

export function ValueTrackLine({ marks }: { readonly marks: readonly TrackMark[] }) {
  const floor = marks.find((mark) => mark.tone === 'floor');
  return (
    <MarkTips className='relative mt-1.5 h-6.5 overflow-hidden rounded-row bg-brand-weak'>
      {floor === undefined ? null : (
        <span
          className='absolute inset-y-0 left-0 bg-line-2'
          style={{ width: `${floor.place}%` }}
        />
      )}
      {marks.map(({ key, tone, place, tip }) => (
        <Mark
          key={key}
          tip={tip}
          tone={tone === 'eatbid' ? 'teal' : undefined}
          className={MARK[tone]}
          style={{ left: `${place}%` }}
        />
      ))}
    </MarkTips>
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
