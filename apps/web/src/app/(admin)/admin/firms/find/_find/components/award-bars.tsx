/** @module 책임: 업체 한 곳의 낙찰과 참여 업체 평균을 나란한 막대 둘로 그린다. 길이와 끊어 그릴지는 받은 대로다(#1676). */
import { cn } from '@/shared/lib/cn';

import type { AwardBar, AwardBars } from '../utils/award-bars';

const AVERAGE = '참여 업체 평균';

function Bar({
  bar,
  className,
  textClassName
}: {
  readonly bar: AwardBar;
  readonly className: string;
  readonly textClassName: string;
}) {
  return (
    <p className='flex h-5 items-center gap-1.5'>
      <span
        className={cn(
          'relative h-2.75 min-w-0.75 shrink-0 overflow-hidden rounded-badge',
          className
        )}
        // 막대 뒤에 수가 설 자리를 남긴 폭에서 잰다.
        style={{ width: `calc((100% - 3.25rem) * ${bar.share.toFixed(4)})` }}
      >
        {bar.cut ? (
          <span className='absolute inset-y-0 end-3.5 w-1 -skew-x-[20deg] bg-panel' />
        ) : null}
      </span>
      <span className={cn('leading-none tabular-nums', textClassName)}>{bar.text}</span>
    </p>
  );
}

export function AwardBarPair({
  bars,
  periodName
}: {
  readonly bars: AwardBars;
  readonly periodName: string;
}) {
  return (
    <div
      role='img'
      aria-label={`${periodName} 낙찰 ${bars.awarded.text}건, ${AVERAGE} ${bars.averageText}건`}
      className='min-w-0'
    >
      <Bar bar={bars.awarded} className='bg-tile-won' textClassName='font-bold text-ink-1' />
      {bars.average === null ? (
        <p className='flex h-5 items-center text-label text-ink-2 tabular-nums'>
          {AVERAGE} {bars.averageText}건
        </p>
      ) : (
        <Bar bar={bars.average} className='bg-ink-4' textClassName='font-semibold text-ink-2' />
      )}
    </div>
  );
}

export function AwardBarLegend() {
  return (
    <span className='flex gap-x-2.5 whitespace-nowrap'>
      <LegendKey className='bg-tile-won'>실제</LegendKey>
      <LegendKey className='bg-ink-4'>{AVERAGE}</LegendKey>
    </span>
  );
}

function LegendKey({
  className,
  children
}: {
  readonly className: string;
  readonly children: string;
}) {
  return (
    <span className='flex items-center gap-1'>
      <span className={cn('size-2.5 rounded-badge', className)} />
      {children}
    </span>
  );
}
