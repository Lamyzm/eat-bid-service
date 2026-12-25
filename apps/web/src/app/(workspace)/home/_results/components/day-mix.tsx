/**
 * @module 책임: 달력 하루의 결과를 색으로 그린다 — 넉넉한 칸에서는 공고 한 건이 점 하나인 묶음, 낮은 칸에서는 비율 막대다. 어느 쪽이 설지는 `results.css`가
 * 칸 크기로 고른다. 건수는 단추 이름과 오른쪽 자료 판이 말하므로 읽기 도구에서 숨긴다.
 */
import { cn } from '@/shared/lib/cn';

import { dayRuns, dotCenter, dotsBox, DOT_SIZE, type DotGrid, type ResultRun } from '../utils/dots';
import type { ResultFigures } from '../utils/month-results';
import type { WaffleMark } from '../utils/waffle';

const STROKE: Readonly<Record<WaffleMark, string>> = {
  won: 'stroke-tile-won',
  above: 'stroke-tile-mark',
  below: 'stroke-tile-track'
};
export const RESULT_GROUND: Readonly<Record<WaffleMark, string>> = {
  won: 'bg-tile-won',
  above: 'bg-tile-mark',
  below: 'bg-tile-track'
};

export function DayMix({
  figures,
  grid
}: {
  readonly figures: ResultFigures;
  /** 점으로 그리기에 많은 달이면 null이고, 그때는 넉넉한 칸에도 막대가 선다. */
  readonly grid: DotGrid | null;
}) {
  const runs = dayRuns(figures);
  return (
    <>
      {grid === null ? null : <DayDots runs={runs} grid={grid} />}
      <span aria-hidden data-slot='calendar-day-mix' data-dots>
        {runs.map(({ mark, count }) => (
          <span
            key={mark}
            className={cn('rounded-full', RESULT_GROUND[mark])}
            style={{ flex: count }}
          />
        ))}
      </span>
    </>
  );
}

/** 길이가 없는 선에 둥근 끝을 달면 점이 된다. 점마다 요소를 두지 않고 결과마다 하나로 그린다. */
function dotsPath(grid: DotGrid, { start, count }: ResultRun): string {
  return Array.from(
    { length: count },
    (_, index) => `M${dotCenter(grid, start + index).join(' ')}h0`
  ).join('');
}

function DayDots({ runs, grid }: { readonly runs: readonly ResultRun[]; readonly grid: DotGrid }) {
  const { width, height } = dotsBox(grid);
  return (
    <span
      aria-hidden
      data-slot='calendar-day-dots'
      data-dots
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {/* 이름에 `size-`가 든 클래스가 없으면 단추가 안의 svg를 아이콘 크기로 줄인다. */}
      <svg
        className='size-full'
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio='xMinYMax meet'
        strokeWidth={DOT_SIZE}
      >
        {runs.map((run) => (
          <path key={run.mark} className={STROKE[run.mark]} d={dotsPath(grid, run)} />
        ))}
      </svg>
    </span>
  );
}
