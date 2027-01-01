/**
 * @module 책임: 지역 낙찰률 칸의 기본 모습 — 가운데 값, 센 낙찰 수, 0.2%p 막대 — 을 그린다. 고른 사업장의 값이 든 막대를 그 값의 색으로 세우고 위에 숫자를 적는다. 사업장의
 * 값이 없으면 이 공고의 낙찰값이 그 자리를 대신한다.
 */
import { Fragment } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import {
  rateDigits,
  ratePercent,
  type Rate
} from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { barAt, type MarketBar, type MarketShape } from '../utils/bars';
import type { OwnMark } from '../utils/own-mark';

const BARS = 21;
/** 축은 하한율 아래 2%p부터 위 2.2%p까지다. 막대의 시작이 축의 첫 숫자다. */
const SPAN = 2;
const BAR = 0.2;
/** 막대 위 숫자가 한쪽으로 가리는 이웃 막대의 수다. 숫자는 그 가운데 가장 높은 막대 위에 선다. */
const COVERED = 4;

const TONES = {
  mine: { bar: 'bg-plot-mine', text: 'text-plot-mine-ink' },
  eatbid: { bar: 'bg-plot-k2', text: 'text-plot-k2-ink' },
  won: { bar: 'bg-plot-won', text: 'text-plot-won-ink' }
} as const;

export function RegionFace({
  market,
  floorRate,
  own,
  won
}: {
  /** 견줄 조건을 모르는 공고면 null이다. */
  readonly market: MarketShape | null;
  readonly floorRate: number;
  readonly own: OwnMark | null;
  readonly won: Rate | null;
}) {
  if (market === null)
    return (
      <>
        <TileNumber size='name'>모름</TileNumber>
        <TileCaption>공고에 지역이나 하한율이 없어 비교할 낙찰 기록을 찾지 못했어요</TileCaption>
      </>
    );
  if (market.total === 0 || market.median === null)
    return (
      <>
        <TileNumber size='fact'>0건</TileNumber>
        <TileCaption>지난 1년 이 지역에 같은 조건의 낙찰이 없어요</TileCaption>
      </>
    );
  return (
    <>
      <TileNumber size='fact'>{formatValuePercent(market.median)}</TileNumber>
      <TileCaption>지난 1년 {formatCount(market.total)}의 가운데 값</TileCaption>
      <TileFigure>
        {/* 막대와 그 위의 숫자는 그림이라 읽히지 않는다. */}
        {own === null ? null : (
          <p className='sr-only'>
            {own.business} {own.name} {ratePercent(own.rate)}
          </p>
        )}
        <Bars
          bars={market.barsOf(floorRate - SPAN, BARS)}
          floorRate={floorRate}
          marks={[
            ...(own === null ? [] : [{ tone: own.kind, rate: own.rate }]),
            ...(won === null ? [] : [{ tone: 'won' as const, rate: won }])
          ]}
        />
      </TileFigure>
    </>
  );
}

function Bars({
  bars,
  floorRate,
  marks
}: {
  readonly bars: readonly MarketBar[];
  readonly floorRate: number;
  /** 축 안에 드는 첫 값 하나만 막대에 표시한다. */
  readonly marks: readonly { readonly tone: keyof typeof TONES; readonly rate: Rate }[];
}) {
  const highest = Math.max(1, ...bars.map(({ count }) => count));
  const heightOf = (count: number) => Math.max(3, (count / highest) * 100);
  const mark = marks.find(({ rate }) => barAt(bars, rate.at) !== -1);
  const hit = mark === undefined ? -1 : barAt(bars, mark.rate.at);
  // 끝의 막대면 숫자가 안쪽으로 밀리므로 가리는 막대도 함께 밀린다.
  const middle = Math.max(COVERED, Math.min(BARS - 1 - COVERED, hit));
  const around = bars.slice(middle - COVERED, middle + COVERED + 1);
  const own = heightOf(bars[hit]?.count ?? 0);
  const rise = Math.max(...around.map(({ count }) => heightOf(count)));
  return (
    <div aria-hidden className='flex h-full flex-col'>
      {/* 막대 위의 숫자가 설 자리는 값이 없을 때도 비워 둔다. 값이 들어올 때 막대의 높이가 바뀌지 않는다. */}
      <div className='relative mt-5 flex min-h-0 flex-1 items-end'>
        {bars.map(({ from, count }, index) => (
          <span key={from} className='flex h-full min-w-0 flex-1 items-end px-px'>
            <span
              className={cn(
                'w-full rounded-t-badge',
                mark !== undefined && index === hit ? TONES[mark.tone].bar : 'bg-plot-market'
              )}
              style={{ height: `${heightOf(count)}%` }}
            />
          </span>
        ))}
        {mark === undefined ? null : (
          // 값이 바뀌면 새 표지다. 같은 표지를 옮기면 사업장을 바꿀 때마다 화면이 밀린 것으로 잡힌다.
          <Fragment key={mark.rate.text}>
            {/* 숫자가 제 막대보다 높이 서므로 둘을 줄로 잇는다. */}
            <span
              className={cn('absolute w-0.5 -translate-x-1/2', TONES[mark.tone].bar)}
              style={{
                left: `${((hit + 0.5) / BARS) * 100}%`,
                bottom: `${own}%`,
                height: `${rise - own}%`
              }}
            />
            <span
              className={cn(
                'absolute -translate-x-1/2 text-table font-bold tabular-nums',
                TONES[mark.tone].text
              )}
              style={{
                left: `clamp(1.5rem, ${((hit + 0.5) / BARS) * 100}%, calc(100% - 1.5rem))`,
                bottom: `${rise}%`
              }}
            >
              {rateDigits(mark.rate)}
            </span>
          </Fragment>
        )}
      </div>
      <div className='relative mt-1 h-4 text-table leading-4 font-medium text-tile-sub tabular-nums'>
        {[-SPAN, 0, SPAN].map((offset) => {
          const at = ((offset + SPAN) / (BARS * BAR)) * 100;
          return (
            <span
              key={offset}
              className={cn('absolute', offset !== -SPAN && '-translate-x-1/2')}
              style={{ left: `${at}%` }}
            >
              {floorRate + offset}%
            </span>
          );
        })}
      </div>
    </div>
  );
}
