/**
 * @module 책임: 달마다 누적한 낙찰 건수를 업체마다 선 하나로 그린다. 고른 업체가 가장 굵고 내 사업장은 파랑이다. 선은 자리 크기에 맞춰 늘어나고(굵기는
 * 그대로) 끝점과 이름표는 HTML로 얹어 찌그러지지 않는다. 건수는 오른쪽 순위가 글로 말하므로 읽기 도구에서 숨긴다.
 */
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';

import type { RaceLine } from '../utils/present-race';

const STROKE: Readonly<Record<RaceLine['role'], string>> = {
  picked: 'stroke-tile-ink stroke-5',
  mine: 'stroke-brand-strong stroke-[3.5]',
  other: 'stroke-(--eb-tile-amber-line-other) stroke-2'
};
/** 내 사업장이 이보다 많으면 선이 겹쳐 띠로 뭉치므로 가늘게 긋는다. */
const FEW = 4;

/** 달 단추 가운데와 선의 점이 같은 세로 줄에 선다. */
function xOf(index: number, months: number): number {
  return ((index + 0.5) / months) * 100;
}

function yOf(height: number): number {
  return (1 - height) * 100;
}

export function RaceChart({
  months,
  lines
}: {
  readonly months: number;
  readonly lines: readonly RaceLine[];
}) {
  const at = (lines[0]?.heights.length ?? 1) - 1;
  const x = xOf(at, months);
  const crowded = lines.filter((line) => line.role === 'mine').length > FEW;
  return (
    <div aria-hidden className='relative min-h-0 flex-1'>
      <div className='absolute inset-x-0 top-9 bottom-3'>
        <span className='absolute -inset-y-3 w-px bg-tile-sub/50' style={{ left: `${x}%` }} />
        <svg
          viewBox='0 0 100 100'
          preserveAspectRatio='none'
          className='absolute inset-0 size-full overflow-visible'
        >
          {lines.map((line) => (
            <polyline
              key={line.supplierPartyId}
              points={line.heights
                .map((height, index) => `${xOf(index, months)},${yOf(height)}`)
                .join(' ')}
              vectorEffect='non-scaling-stroke'
              className={cn(
                'fill-none [stroke-linecap:round] [stroke-linejoin:round]',
                STROKE[line.role],
                crowded && line.role === 'mine' && 'stroke-2'
              )}
            />
          ))}
        </svg>
        {lines
          .filter((line) => line.role !== 'other')
          .map((line) => (
            <EndPoint key={line.supplierPartyId} line={line} x={x} />
          ))}
      </div>
    </div>
  );
}

function EndPoint({ line, x }: { readonly line: RaceLine; readonly x: number }) {
  const place = { left: `${x}%`, top: `${yOf(line.heights.at(-1) ?? 0)}%` };
  if (line.role === 'mine')
    return (
      <span
        className='absolute size-2.5 -translate-1/2 rounded-full bg-brand-strong'
        style={place}
      />
    );
  return (
    <>
      <span className='absolute size-3.5 -translate-1/2 rounded-full bg-tile-ink' style={place} />
      <span
        className={cn(
          // 다른 업체의 선이 이름 위로 지나가도 읽히게 칸 바탕을 깐다.
          'absolute max-w-44 -translate-y-[calc(100%+0.5rem)] truncate rounded-chip bg-tile-ground/85 text-control font-bold tabular-nums',
          x > 50 ? '-ml-2.5 -translate-x-full' : 'ml-2.5'
        )}
        style={place}
      >
        {line.name} <FlowText roll='digits'>{formatCount(line.count)}</FlowText>
      </span>
    </>
  );
}
