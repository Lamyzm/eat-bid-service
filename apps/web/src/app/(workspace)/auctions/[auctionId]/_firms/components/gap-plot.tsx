/** @module 책임: 한 업체가 공고마다 하한에서 얼마나 위아래로 넣었는지 줄기와 점으로 그린다. 점을 짚으면 날짜, 값, 하한과의 차이, 등수가 뜬다. */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { withJosa } from '@/shared/lib/josa';
import { formatValuePercent } from '@/shared/lib/number-format';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { gapSigned } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { gapPlot, type FirmGap, type GapSpot } from '../utils/firm-gaps';
import { placeText } from '../utils/place-text';

interface Pointed {
  readonly found: FirmGap;
  /** 그림 폭에서의 몫(0~1)이다. */
  readonly along: number;
  readonly y: number;
}

export function GapPlot({
  name,
  mine,
  gaps
}: {
  readonly name: string;
  readonly mine: boolean;
  readonly gaps: readonly (FirmGap | null)[];
}) {
  const [pointed, setPointed] = useState<Pointed | null>(null);
  return (
    <div className='relative flex min-h-0 flex-1 flex-col'>
      <BoardPlot
        label={`${withJosa(name, '이/가')} 넣은 값과 하한의 차이를 공고마다 그린 그림. 등수는 표에 있어요`}
        svgProps={{ onPointerLeave: () => setPointed(null) }}
      >
        {({ width, height, unit }) => {
          const { left, floorY, radius, ticks, spots } = gapPlot(gaps, { width, height });
          const column = (width - left) / Math.max(1, gaps.length);
          return (
            <>
              <rect
                x={left}
                y={floorY}
                width={width - left}
                height={height - floorY}
                rx={6}
                className='fill-tile-ink'
                opacity={0.08}
              />
              {ticks.map(({ y, text }) => (
                <g key={text}>
                  <path d={`M${left} ${y}H${width}`} className='stroke-tile-ink' opacity={0.12} />
                  <AxisText x={left} y={y}>
                    {text}
                  </AxisText>
                </g>
              ))}
              <path d={`M${left} ${floorY}H${width}`} strokeWidth={2} className='stroke-tile-ink' />
              <AxisText x={left} y={floorY}>
                하한
              </AxisText>
              {spots.map((spot) => (
                <g key={spot.found.auctionId}>
                  <path
                    d={`M${spot.x} ${floorY}V${spot.y}`}
                    strokeWidth={2}
                    className='stroke-tile-ink'
                    opacity={0.3}
                  />
                  <Mark spot={spot} radius={radius} mine={mine} />
                  <rect
                    x={spot.x - column / 2}
                    width={column}
                    height={height}
                    fill='transparent'
                    onPointerEnter={() =>
                      setPointed({ found: spot.found, along: spot.x / width, y: spot.y * unit })
                    }
                  />
                </g>
              ))}
            </>
          );
        }}
      </BoardPlot>
      {pointed === null ? null : <GapTip pointed={pointed} />}
    </div>
  );
}

/** 이 자리보다 높은 점의 글은 점 아래에 띄운다. */
const NEAR_TOP = 64;

/** 떠 있는 창 부품은 Esc를 먼저 받아 칸이 닫히지 않는다. 짚은 글은 그림 안에 그린다. */
function GapTip({ pointed: { found, along, y } }: { readonly pointed: Pointed }) {
  const below = y < NEAR_TOP;
  return (
    <p
      className='pointer-events-none absolute z-1 rounded-row bg-ink-1 px-2.5 py-1.5 text-table font-semibold whitespace-nowrap text-panel tabular-nums'
      style={{
        left: `${along * 100}%`,
        top: y,
        transform: `translate(-${along * 100}%, ${below ? '0.75rem' : 'calc(-100% - 0.75rem)'})`
      }}
    >
      {found.day} {found.won ? '낙찰' : placeText(found.place)}{' '}
      {formatValuePercent(found.rate.text)}
      <span className='block'>하한과의 차이 {gapSigned(found.gap)}</span>
    </p>
  );
}

function AxisText({
  x,
  y,
  children
}: {
  readonly x: number;
  readonly y: number;
  readonly children: string;
}) {
  return (
    <text
      x={x - 6}
      y={y + 4.5}
      textAnchor='end'
      className='fill-tile-sub text-table font-medium tracking-tight tabular-nums'
    >
      {children}
    </text>
  );
}

/** 축 밖의 값은 점 대신 그쪽을 가리키는 세모다. */
function Mark({
  spot: { found, x, y, beyond },
  radius,
  mine
}: {
  readonly spot: GapSpot;
  readonly radius: number;
  readonly mine: boolean;
}) {
  const paint = cn(
    found.won ? 'fill-plot-won stroke-tile-ink' : mine ? 'fill-plot-mine' : 'fill-tile-ink'
  );
  if (beyond !== null) {
    const turn = beyond === 'up' ? -1 : 1;
    return <path d={`M${x} ${y + 6 * turn}l-5 ${-9 * turn}h10z`} className={paint} />;
  }
  return (
    <circle
      cx={x}
      cy={y}
      r={found.won ? radius + 2.5 : radius}
      strokeWidth={found.won ? 1.5 : 0}
      className={paint}
    />
  );
}
