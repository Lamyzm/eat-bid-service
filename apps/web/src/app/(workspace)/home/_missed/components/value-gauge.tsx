/**
 * @module 책임: 공고 하나의 하한·실제 낙찰·eatbid·내 값을 가로 자 위에 이름과 숫자로 세운다. 하한부터 낙찰값 바로 앞까지가 낙찰받는 자리라 옅게 칠한다.
 * 내 사업장이 둘 이상 넣은 공고는 낙찰값에 가까운 곳의 이름과 값을 첫 줄에 늘어놓고, 자 위의 점은 짚으면 이름과 값을 말한다(`mark-tips.tsx`).
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatBidValuePercent, formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';

import { Mark, MarkTips } from '@/app/(workspace)/home/_components/mark-tips';
import type {
  GaugeBid,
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

/** 양 끝에 이름표가 바깥으로 펼쳐질 자리를 남긴 뒤의 가로 자리다. `cqw`는 자 전체 폭(`@container`)이다. */
const TRACK = '(100cqw - var(--edge) - var(--edge-end))';
const SLIDE = 'duration-(--motion-duration-grow) ease-(--motion-easing-settle)';

/**
 * 자 위의 한 자리다. 다른 공고를 고르면 그 위의 점과 이름표가 새 자리로 미끄러진다. 자 폭만 한 틀을 제 폭의 몫만큼 밀므로, 창 크기가 바뀔 때는
 * 미끄러지지 않고 바로 따라간다.
 */
function At({ place, children }: { readonly place: number; readonly children: ReactNode }) {
  return (
    <span
      className={cn(
        'pointer-events-none absolute inset-y-0 right-(--edge-end) left-(--edge) transition-[translate]',
        SLIDE
      )}
      style={{ translate: `${(place * 100).toFixed(3)}%` }}
    >
      {children}
    </span>
  );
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
      const between = gap === null ? '100cqw' : `${TRACK} * ${gap} - 0.5rem`;
      return `min(${between}, 2 * ${before}, 2 * ${after})`;
    }
  }
}

function rateText(tone: GaugeTone, rate: string): string {
  return tone === 'eatbid' ? formatBidValuePercent(rate) : formatValuePercent(rate);
}

/** 이름 아래에 값이 선다. 첫 줄을 내 값들이 쓰는 공고(`inline`)는 낙찰 이름표가 둘째 줄에 이름과 값을 나란히 쓴다. */
function Label({
  label,
  name,
  inline
}: {
  readonly label: GaugeLabel;
  readonly name: string;
  readonly inline: boolean;
}) {
  return (
    <span
      className={cn(
        'absolute left-0 text-table leading-tight font-semibold whitespace-nowrap',
        UPPER.has(label.tone) ? 'top-0' : 'bottom-0 lg:bottom-7',
        inline && 'top-5 flex items-baseline gap-1 lg:top-5.5',
        TONE[label.tone],
        SIDE[label.side]
      )}
      style={{ maxWidth: roomOf(label) }}
    >
      <span className='block truncate'>{name}</span>
      <b className={cn('block leading-tight font-bold', inline ? 'text-label' : 'text-subhead')}>
        <FlowText roll='digits'>{rateText(label.tone, label.rate)}</FlowText>
      </b>
    </span>
  );
}

/** 자 위 첫 줄에 이름과 값을 쓰는 내 사업장 수다. 좁은 화면은 하나 적다. */
const NAMED = 3;

/** 내 사업장이 둘 이상 넣은 공고의 이름과 값이다. 자리가 모자란 곳은 수로 말하고, 자 위의 점을 짚으면 나온다. */
function MineLine({
  mine,
  nameOf
}: {
  readonly mine: readonly GaugeBid[];
  readonly nameOf: NameOfTone;
}) {
  const others = mine.length - NAMED;
  return (
    <p className='absolute inset-x-0 top-0 flex items-baseline gap-x-3 text-table leading-tight font-semibold whitespace-nowrap text-brand-strong lg:gap-x-4'>
      {mine
        .filter(({ nearness }) => nearness < NAMED)
        .map(({ businessId, rate, nearness }) => (
          <span
            key={businessId}
            className={cn(
              'flex min-w-0 items-baseline gap-1',
              nearness === NAMED - 1 && 'max-lg:hidden'
            )}
          >
            <span className='truncate'>{nameOf('mine', businessId)}</span>
            <b className='text-label leading-tight font-bold'>{formatValuePercent(rate)}</b>
          </span>
        ))}
      {others < 0 ? null : (
        <span className='shrink-0 font-medium text-ink-2 lg:hidden'>
          외 {formatCount(others + 1, '곳')}
        </span>
      )}
      {others < 1 ? null : (
        <span className='shrink-0 font-medium text-ink-2 max-lg:hidden'>
          외 {formatCount(others, '곳')}
        </span>
      )}
    </p>
  );
}

export function ValueGauge({
  gauge,
  nameOf
}: {
  readonly gauge: Gauge;
  readonly nameOf: NameOfTone;
}) {
  const { floor, winning, eatbid, mine, labels, ticks } = gauge;
  const tip = (tone: GaugeTone, rate: string, businessId: string | null = null) =>
    `${nameOf(tone, businessId)} ${rateText(tone, rate)}`;
  const listed = mine.length > 1;
  return (
    <div className='@container relative h-29 [--edge-end:5rem] [--edge:5.75rem] tabular-nums lg:h-40 lg:[--edge-end:5.75rem] lg:[--edge:6.5rem]'>
      <MarkTips className='absolute inset-0'>
        <div className='absolute inset-x-0 top-10.5 h-8 overflow-hidden rounded-control bg-brand-weak lg:top-11.5 lg:h-10'>
          {floor === null ? null : (
            <At place={floor.place}>
              <span className='absolute inset-y-0 right-full w-[100cqw] bg-line-2' />
            </At>
          )}
          {floor === null || winning === null ? null : (
            <At place={floor.place}>
              <span
                data-tile-tone='amber'
                className={cn(
                  'absolute inset-0 origin-left bg-tile-track transition-[scale]',
                  SLIDE
                )}
                style={{ scale: `${(winning.place - floor.place).toFixed(5)} 1` }}
              />
            </At>
          )}
        </div>
        {floor === null ? null : (
          <At place={floor.place}>
            <Mark
              tip={tip('floor', floor.rate)}
              className='top-10.5 left-0 h-8 w-px lg:top-11.5 lg:h-10'
            />
          </At>
        )}
        {winning === null ? null : (
          <At place={winning.place}>
            <Mark
              tip={tip('winning', winning.rate)}
              className='top-9.5 left-0 h-10 w-1 -translate-x-1/2 rounded-full bg-tile-won lg:top-10.5 lg:h-12'
            />
          </At>
        )}
        {mine.map(({ businessId, rate, place }) => (
          <At key={businessId} place={place}>
            <Mark tip={tip('mine', rate, businessId)} className={cn(DOT, 'bg-brand-strong')} />
          </At>
        ))}
        <At place={eatbid.place}>
          <Mark tip={tip('eatbid', eatbid.rate)} tone='teal' className={cn(DOT, 'bg-tile-mark')} />
        </At>
        <div className='absolute inset-x-0 bottom-0 h-5.5 border-t border-line text-table leading-6 text-ink-3 max-lg:hidden'>
          {ticks.map(({ place, text }) => (
            <span
              key={text}
              className='absolute -translate-x-1/2 before:absolute before:-top-px before:left-1/2 before:h-1.25 before:border-l before:border-ink-3'
              style={{ left: `calc(var(--edge) + ${TRACK} * ${place})` }}
            >
              {text}
            </span>
          ))}
        </div>
      </MarkTips>
      {listed ? <MineLine mine={mine} nameOf={nameOf} /> : null}
      {labels.map((label) => (
        <At key={label.tone} place={label.place}>
          <Label
            label={label}
            name={nameOf(label.tone, label.businessId)}
            inline={listed && label.tone === 'winning'}
          />
        </At>
      ))}
    </div>
  );
}

const DOT =
  'top-14.5 left-0 size-5.5 -translate-1/2 rounded-full border-3 border-panel lg:top-16.5';
