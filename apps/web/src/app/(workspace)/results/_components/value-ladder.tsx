/** @module 책임: 값 사다리를 그린다 — 왼쪽 세로 막대에 실제 간격대로 찍은 점, 꺾인 선으로 이은 이름표(이름·값·낙찰값과 차이). 그림은 꾸밈이고 읽을 것은 모두 이름표에 있다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';

import { TINY_GAP } from '../_utils/gap';
import { useRoom } from '../_hooks/use-room';
import { placeLadder, type LadderLine, type LadderPlaces } from '../_utils/value-ladder';
import { MethodShape } from './method-shape';

/** 이름표 한 줄의 높이(rem)다. */
const LINE = 1.75;
/** 그림이 이보다 낮아지지 않는다. */
const LEAST = 12;

const TEXT: Readonly<Record<LadderLine['mark']['kind'], string>> = {
  winning: 'text-caution font-bold',
  floor: 'text-ink-3',
  mine: 'text-brand-strong font-bold',
  method: 'text-eatbid'
};

export function ValueLadder({ lines }: { readonly lines: readonly LadderLine[] }) {
  const [measure, room] = useRoom();
  const places =
    room === null
      ? null
      : placeLadder(
          lines.map(({ rate }) => Number(rate)),
          Math.max(LEAST, room - 0.125),
          LINE
        );
  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <div
        aria-hidden
        className='flex justify-end gap-2 pb-1 text-table whitespace-nowrap text-ink-3'
      >
        <span>값(%)</span>
        <span>낙찰과 차이</span>
      </div>
      <div ref={measure} className='min-h-48 flex-1'>
        {places === null ? null : (
          <div className='relative' style={{ height: `${places.height}rem` }}>
            <LadderRail lines={lines} places={places} />
            <ul className='tabular-nums'>
              {lines.map((line, index) => (
                <LadderLabel key={line.key} line={line} top={places.labels[index] ?? 0} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

/** 단위는 머리가 말한다. 좁은 카드에서 이름이 잘리지 않게 줄마다 되풀이하지 않는다. */
function bare(text: string | null) {
  return text === TINY_GAP ? '<0.001' : text?.replace(/%p?$/u, '');
}

function LadderLabel({ line, top }: { readonly line: LadderLine; readonly top: number }) {
  const format = line.mark.kind === 'method' ? formatBidValuePercent : formatValuePercent;
  return (
    <li
      className={cn(
        'absolute right-0 left-11 flex h-7 -translate-y-1/2 items-center gap-2 text-label',
        TEXT[line.mark.kind],
        line.picked && 'font-bold'
      )}
      style={{ top: `${top}rem` }}
    >
      <span title={line.name} className='min-w-0 flex-1 truncate'>
        {line.name}
      </span>
      <span className='shrink-0 text-right'>
        <span className='sr-only'>값 </span>
        {bare(format(line.rate))}
      </span>
      <span className='w-15 shrink-0 text-right'>
        <span className='sr-only'>낙찰값과 차이 </span>
        {bare(line.gap) ?? (line.mark.kind === 'winning' ? '0' : '–')}
      </span>
    </li>
  );
}

/** 막대의 가운데와 이름표 사이의 자리(rem)다. */
const RAIL = { left: 0.125, width: 0.875, middle: 0.5625 } as const;

function LadderRail({
  lines,
  places: { height, dots, labels }
}: {
  readonly lines: readonly LadderLine[];
  readonly places: LadderPlaces;
}) {
  const at = (kind: LadderLine['mark']['kind']) =>
    dots[lines.findIndex(({ mark }) => mark.kind === kind)];
  const floor = at('floor');
  const winning = at('winning');
  return (
    <svg
      aria-hidden
      viewBox={`0 0 2.625 ${height}`}
      className='absolute top-0 left-0 w-10.5 overflow-visible'
      style={{ height: `${height}rem` }}
    >
      <rect
        x={RAIL.left}
        width={RAIL.width}
        height={height}
        rx={RAIL.width / 2}
        className='fill-press'
      />
      {floor === undefined ? null : (
        <path
          d={`M${RAIL.left} ${floor}V${RAIL.width / 2}a${RAIL.width / 2} ${RAIL.width / 2} 0 0 1 ${RAIL.width} 0V${floor}z`}
          className='fill-brand-weak'
        />
      )}
      {floor === undefined || winning === undefined || winning > floor ? null : (
        <rect
          x={RAIL.left}
          y={winning}
          width={RAIL.width}
          height={floor - winning}
          className='fill-(--eb-tile-amber)'
        />
      )}
      {lines.map((line, index) => {
        const dot = dots[index] ?? 0;
        const label = labels[index] ?? 0;
        return (
          <g key={line.key}>
            <path
              d={`M1.1875 ${dot}h.25L2.0625 ${label}h.375`}
              className='fill-none stroke-ink-3'
              strokeWidth={0.0625}
              strokeOpacity={0.5}
            />
            <LadderDot line={line} y={dot} />
          </g>
        );
      })}
    </svg>
  );
}

function LadderDot({ line, y }: { readonly line: LadderLine; readonly y: number }) {
  switch (line.mark.kind) {
    case 'floor':
      return <path d={`M0 ${y}H1.125`} className='stroke-ink-3' strokeWidth={0.125} />;
    case 'winning':
      return <path d={`M0 ${y}H1.125`} className='stroke-tile-won' strokeWidth={0.25} />;
    case 'mine':
      return (
        <circle
          cx={RAIL.middle}
          cy={y}
          r={0.3125}
          strokeWidth={0.125}
          className={cn('stroke-brand', line.below ? 'fill-panel' : 'fill-brand')}
        />
      );
    case 'method':
      return (
        <g transform={`translate(${RAIL.middle} ${y}) scale(.0625)`}>
          <MethodShape method={line.mark.method} hollow={line.below} />
        </g>
      );
  }
}
