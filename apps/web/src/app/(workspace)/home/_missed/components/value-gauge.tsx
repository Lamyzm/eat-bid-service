/**
 * @module 책임: 공고 하나의 하한·실제 낙찰·eatbid·내 값을 가로 자 위에 이름과 숫자로 세운다. 하한부터 낙찰값 바로 앞까지가 낙찰받는 자리라 옅게 칠한다.
 * 숫자는 이름표와 아래 표가 말하므로 자와 눈금은 읽기 도구에서 숨긴다.
 */
import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';

import type { GaugeLabel, GaugeSide, GaugeTone, ValueGauge as Gauge } from '../utils/value-gauge';

const TONE: Readonly<Record<GaugeTone, string>> = {
  winning: 'text-caution',
  mine: 'text-brand-strong',
  floor: 'text-ink-2',
  eatbid: 'text-eatbid'
};
/** 위에는 낙찰과 내 값, 아래에는 하한과 eatbid 값이 선다. */
const UPPER: ReadonlySet<GaugeTone> = new Set(['winning', 'mine']);
const SIDE: Readonly<Record<GaugeSide, string>> = {
  left: '-translate-x-full -ml-1 text-right',
  center: '-translate-x-1/2 text-center',
  right: 'ml-1 text-left'
};

/** 양 끝에 이름표가 바깥으로 펼쳐질 자리를 남긴 뒤의 가로 자리다. */
const TRACK = '(100% - var(--edge) - var(--edge-end))';

function placed(place: number): CSSProperties {
  return { left: `calc(var(--edge) + ${TRACK} * ${place})` };
}

/** 이름표가 자 밖이나 이웃 이름표에 닿지 않고 쓸 수 있는 폭이다. 긴 상호는 이 폭까지 다 쓰고 나서야 줄인다. */
function roomOf({ side, place, gap }: GaugeLabel): string {
  const before = `(var(--edge) + ${TRACK} * ${place} - 0.25rem)`;
  const after = `(var(--edge-end) + ${TRACK} * ${1 - place} - 0.25rem)`;
  switch (side) {
    case 'left':
      return `calc(${before})`;
    case 'right':
      return `calc(${after})`;
    case 'center': {
      const between = gap === null ? '100%' : `${TRACK} * ${gap} - 0.5rem`;
      return `min(${between}, 2 * ${before}, 2 * ${after})`;
    }
  }
}

function Label({ label, name }: { readonly label: GaugeLabel; readonly name: string }) {
  return (
    <span
      className={cn(
        'absolute text-table leading-tight font-semibold whitespace-nowrap',
        UPPER.has(label.tone) ? 'top-0' : 'bottom-0 lg:bottom-7',
        TONE[label.tone],
        SIDE[label.side]
      )}
      style={{ ...placed(label.place), maxWidth: roomOf(label) }}
    >
      <span className='block truncate'>{name}</span>
      <b className='block text-subhead leading-tight font-bold'>
        {label.tone === 'eatbid'
          ? formatBidValuePercent(label.rate)
          : formatValuePercent(label.rate)}
      </b>
    </span>
  );
}

export function ValueGauge({
  gauge,
  nameOf
}: {
  readonly gauge: Gauge;
  readonly nameOf: (label: GaugeLabel) => string;
}) {
  const { floor, winning, eatbid, mine, labels, ticks } = gauge;
  return (
    <div className='relative h-29 [--edge-end:5rem] [--edge:5.75rem] tabular-nums lg:h-40 lg:[--edge-end:5.75rem] lg:[--edge:6.5rem]'>
      <div
        aria-hidden
        className='absolute inset-x-0 top-10.5 h-8 overflow-hidden rounded-control bg-brand-weak lg:top-11.5 lg:h-10'
      >
        {floor === null ? null : (
          <span
            className='absolute inset-y-0 left-0 -translate-x-full bg-line-2'
            style={{ ...placed(floor), width: '100%' }}
          />
        )}
        {floor === null || winning === null ? null : (
          <span
            data-tile-tone='amber'
            className='absolute inset-y-0 bg-tile-track'
            style={{
              ...placed(floor),
              width: `calc((100% - var(--edge) - var(--edge-end)) * ${winning - floor})`
            }}
          />
        )}
      </div>
      {winning === null ? null : (
        <span
          aria-hidden
          className='absolute top-9.5 h-10 w-1 -translate-x-1/2 rounded-full bg-tile-won lg:top-10.5 lg:h-12'
          style={placed(winning)}
        />
      )}
      {mine.map(({ businessId, place }) => (
        <span
          key={businessId}
          aria-hidden
          className={cn(DOT, 'bg-brand-strong')}
          style={placed(place)}
        />
      ))}
      <span
        aria-hidden
        data-tile-tone='teal'
        className={cn(DOT, 'bg-tile-mark')}
        style={placed(eatbid)}
      />
      {labels.map((label) => (
        <Label key={label.tone} label={label} name={nameOf(label)} />
      ))}
      <div
        aria-hidden
        className='absolute inset-x-0 bottom-0 h-5.5 border-t border-line text-table leading-6 text-ink-3 max-lg:hidden'
      >
        {ticks.map(({ place, text }) => (
          <span
            key={text}
            className='absolute -translate-x-1/2 before:absolute before:-top-px before:left-1/2 before:h-1.25 before:border-l before:border-ink-3'
            style={placed(place)}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

const DOT =
  'absolute top-14.5 size-5.5 -translate-1/2 rounded-full border-3 border-panel lg:top-16.5';
