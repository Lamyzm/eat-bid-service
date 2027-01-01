/** @module 책임: 펼친 지역 분포 위에 사업장의 값, 견줄 낙찰값, 가운데 값을 이름과 숫자, 세로줄로 세운다. 이름이 비켜서면 줄이 꺾여 제 값으로 간다. */
'use client';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { placePins, type SpreadPin } from '../utils/spread';

const TONES = {
  mine: { line: 'stroke-plot-mine', text: 'fill-plot-mine-ink' },
  eatbid: { line: 'stroke-plot-k2', text: 'fill-plot-k2-ink' },
  won: { line: 'stroke-plot-won-ink', text: 'fill-plot-won-ink' },
  plain: { line: 'stroke-ink-3', text: 'fill-ink-1' }
} as const;

/** 이름, 숫자, 줄이 시작하는 자리, 줄이 꺾여 제 값에 닿는 자리다. */
const ROWS = { name: 12, digits: 30, from: 37, straight: 54 };
/** 줄은 글의 폭 안에서 시작한다. */
const INSET = 8;

export function SpreadPins({
  pins,
  from,
  to
}: {
  readonly pins: readonly SpreadPin[];
  readonly from: number;
  readonly to: number;
}) {
  return (
    <div className='pointer-events-none absolute inset-0 flex flex-col'>
      <BoardPlot label={pins.map(({ name, text }) => `${name} ${text}`).join(', ')}>
        {({ width, height }) =>
          placePins(pins, { width, from, to }).map(
            ({ key, tone, name, text, line, label, half }) => {
              const start = Math.max(label - half + INSET, Math.min(label + half - INSET, line));
              return (
                <g key={key}>
                  <path
                    d={`M${start} ${ROWS.from}L${line} ${ROWS.straight}V${height}`}
                    fill='none'
                    strokeWidth={2}
                    className={TONES[tone].line}
                  />
                  <text
                    x={label}
                    y={ROWS.name}
                    textAnchor='middle'
                    className='fill-ink-2 text-table'
                  >
                    {name}
                  </text>
                  <text
                    x={label}
                    y={ROWS.digits}
                    textAnchor='middle'
                    className={`text-control font-bold tabular-nums ${TONES[tone].text}`}
                  >
                    {text}
                  </text>
                </g>
              );
            }
          )
        }
      </BoardPlot>
    </div>
  );
}
