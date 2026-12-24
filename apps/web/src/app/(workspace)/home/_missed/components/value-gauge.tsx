/**
 * @module 책임: 공고 하나의 하한·실제 낙찰·eatbid·내 값을 가로 자 위에 이름과 숫자로 세운다. 하한부터 낙찰값 바로 앞까지가 낙찰받는 자리라 칠한다. 이름표가
 * 없는 내 사업장의 점은 짚으면 이름과 값을 말한다(`mark-tips.tsx`).
 */
import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';

import { Mark, MarkTips } from '@/app/(workspace)/home/_components/mark-tips';
import type {
  GaugeLabel,
  GaugeSide,
  GaugeTone,
  NameOfTone,
  ValueGauge as Gauge
} from '../utils/value-gauge';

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

/** 점은 자 밖의 값이어도 자 끝 안쪽에 선다. */
function dotted(place: number): CSSProperties {
  return {
    left: `clamp(1rem, var(--edge) + ${TRACK} * ${place}, 100% - 1rem)`
  };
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

function rateText(tone: GaugeTone, rate: string): string {
  return tone === 'eatbid' ? formatBidValuePercent(rate) : formatValuePercent(rate);
}

/** 이름 아래에 값이 선다. */
function Label({ label, name }: { readonly label: GaugeLabel; readonly name: string }) {
  return (
    <span
      className={cn(
        'absolute text-table leading-tight font-semibold whitespace-nowrap lg:text-label lg:leading-tight',
        UPPER.has(label.tone) ? 'top-0' : 'bottom-0',
        TONE[label.tone],
        SIDE[label.side]
      )}
      style={{ ...placed(label.place), maxWidth: roomOf(label) }}
    >
      <span className='block truncate'>{name}</span>
      <b className='block text-subhead leading-tight font-bold lg:text-heading lg:leading-tight'>
        {rateText(label.tone, label.rate)}
      </b>
    </span>
  );
}

export function ValueGauge({
  gauge,
  nameOf
}: {
  readonly gauge: Gauge;
  readonly nameOf: NameOfTone;
}) {
  const { floor, winning, eatbid, mine, labels } = gauge;
  const tip = (tone: GaugeTone, rate: string, businessId: string | null = null) =>
    `${nameOf(tone, businessId)} ${rateText(tone, rate)}`;
  return (
    <div className='relative h-29 [--edge-end:5rem] [--edge:5.75rem] tabular-nums lg:h-34 lg:[--edge-end:5.75rem] lg:[--edge:6.5rem]'>
      <MarkTips className='absolute inset-0'>
        <div className='absolute inset-x-0 top-10.5 h-8 overflow-hidden rounded-control bg-brand-weak lg:top-11.5 lg:h-11'>
          {floor === null ? null : (
            <span
              className='absolute inset-y-0 left-0 -translate-x-full bg-line-2'
              style={{ ...placed(floor.place), width: '100%' }}
            />
          )}
          {floor === null || winning === null ? null : (
            <span
              data-tile-tone='amber'
              className='absolute inset-y-0 bg-tile-track'
              style={{
                ...placed(floor.place),
                width: `calc(${TRACK} * ${winning.place - floor.place})`
              }}
            />
          )}
        </div>
        {floor === null ? null : (
          <Mark
            tip={tip('floor', floor.rate)}
            className='top-10.5 h-8 w-px lg:top-11.5 lg:h-11'
            style={placed(floor.place)}
          />
        )}
        {winning === null ? null : (
          <Mark
            tip={tip('winning', winning.rate)}
            className='top-9.5 h-10 w-1 -translate-x-1/2 rounded-full bg-tile-won lg:top-10.5 lg:h-13'
            style={placed(winning.place)}
          />
        )}
        {/* 이름표가 붙은 점이 다른 내 값의 점 위에 선다. */}
        {mine.toReversed().map(({ businessId, rate, place }) => (
          <Mark
            key={businessId}
            tip={tip('mine', rate, businessId)}
            className={cn(DOT, 'bg-brand-strong')}
            style={dotted(place)}
          />
        ))}
        <Mark
          tip={tip('eatbid', eatbid.rate)}
          tone='teal'
          className={cn(DOT, 'bg-tile-mark')}
          style={placed(eatbid.place)}
        />
      </MarkTips>
      {labels.map((label) => (
        <Label key={label.tone} label={label} name={nameOf(label.tone, label.businessId)} />
      ))}
    </div>
  );
}

const DOT =
  'top-14.5 size-5.5 -translate-1/2 rounded-full border-3 border-panel lg:top-17 lg:size-6';
