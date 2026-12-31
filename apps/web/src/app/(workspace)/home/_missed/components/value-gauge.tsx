/**
 * @module 책임: 공고 하나의 하한·실제 낙찰·eatbid·내 값을 가로 자 위에 이름과 숫자로 세운다. 하한부터 낙찰값 바로 앞까지가 낙찰받는 자리라 칠한다. 이름표가
 * 없는 내 사업장의 점은 짚으면 이름과 값을 말한다(`mark-tips.tsx`).
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';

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

/** 양 끝에 이름표가 바깥으로 펼쳐질 자리를 남긴 뒤의 가로 자리다. `cqw`는 자 전체 폭(`@container`)이다. */
const TRACK = '(100cqw - var(--edge) - var(--edge-end))';
const SLIDE = 'duration-(--motion-duration-grow) ease-(--motion-easing-settle)';

/**
 * 자 위의 한 자리다. 다른 공고를 고르면 그 위의 점과 이름표가 새 자리로 미끄러진다. 자 폭만 한 틀을 제 폭의 몫만큼 밀므로, 창 크기가 바뀔 때는
 * 미끄러지지 않고 바로 따라간다. `inside`인 점은 자 밖의 값이어도 자 끝 안쪽에 선다.
 */
function At({
  place,
  inside = false,
  children
}: {
  readonly place: number;
  readonly inside?: boolean;
  readonly children: ReactNode;
}) {
  const at = `${(place * 100).toFixed(3)}%`;
  return (
    <span
      className={cn(
        'pointer-events-none absolute inset-y-0 right-(--edge-end) left-(--edge) transition-[translate]',
        SLIDE
      )}
      style={{
        translate: inside ? `clamp(1rem - var(--edge), ${at}, 100% + var(--edge-end) - 1rem)` : at
      }}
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

/** 이름 아래에 값이 선다. 값을 끌어 고르고 복사할 수 있다. */
function Label({ label, name }: { readonly label: GaugeLabel; readonly name: string }) {
  return (
    <span
      className={cn(
        'pointer-events-auto absolute left-0 text-table leading-tight font-semibold whitespace-nowrap',
        UPPER.has(label.tone) ? 'top-0' : 'bottom-0',
        SIDE[label.side]
      )}
      style={{ maxWidth: roomOf(label) }}
    >
      <span className='block truncate text-ink-2'>{name}</span>
      <b className={cn('block text-control leading-tight font-bold', TONE[label.tone])}>
        <FlowText>{rateText(label.tone, label.rate)}</FlowText>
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
    <div
      data-slot='value-gauge'
      className='@container relative [--edge-end:5rem] [--edge:5rem] tabular-nums'
    >
      <MarkTips className='absolute inset-0'>
        <div className='absolute inset-x-0 top-(--band-top) h-(--band) overflow-hidden rounded-chip bg-brand-weak'>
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
              className='top-(--band-top) left-0 h-(--band) w-px'
            />
          </At>
        )}
        {winning === null ? null : (
          <At place={winning.place}>
            <Mark
              tip={tip('winning', winning.rate)}
              className='top-[calc(var(--band-top)-0.1875rem)] left-0 h-[calc(var(--band)+0.375rem)] w-1 -translate-x-1/2 bg-tile-won'
            />
          </At>
        )}
        {/* 이름표가 붙은 점이 다른 내 값의 점 위에 선다. */}
        {mine.toReversed().map(({ businessId, rate, place, isBelowFloor }) => (
          <At key={businessId} place={place} inside>
            <Mark
              tip={tip('mine', rate, businessId)}
              className={cn(
                DOT,
                isBelowFloor ? 'border-brand-strong bg-panel' : 'border-panel bg-brand-strong'
              )}
            />
          </At>
        ))}
        {eatbid === null ? null : (
          <At place={eatbid.place}>
            <Mark
              tip={tip('eatbid', eatbid.rate)}
              className={cn(
                DOT,
                eatbid.isBelowFloor
                  ? 'border-(--eb-tile-teal-mark) bg-panel'
                  : 'border-panel bg-(--eb-tile-teal-mark)'
              )}
            />
          </At>
        )}
      </MarkTips>
      {labels.map((label) => (
        <At key={label.tone} place={label.place}>
          <Label label={label} name={nameOf(label.tone, label.businessId)} />
        </At>
      ))}
    </div>
  );
}

const DOT =
  'top-[calc(var(--band-top)+var(--band)/2)] left-0 size-4.5 -translate-1/2 rounded-full border-2';
