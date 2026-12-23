/**
 * @module 책임: 이번 달 공고를 한 칸에 하나씩 채운 네모 그림을 그린다. 몇 열로 세울지는 자리의 가로세로 비에 맞춰 `results.css`가 고른다. 숫자는 칸의 글과
 * 범례가 말하므로 읽기 도구에서 숨긴다.
 */
import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';

import { WAFFLE_RATIOS, waffleGrid, type WaffleMark } from '../utils/waffle';
import './results.css';

const MARK: Readonly<Record<WaffleMark | 'ghost', string>> = {
  won: 'bg-tile-won',
  above: 'bg-tile-mark',
  below: 'bg-tile-track',
  ghost: 'bg-tile-line'
};

/** 비율마다의 열과 줄 수를 CSS 변수로 싣는다(`--c4`·`--r4`는 4:1 자리의 것이다). */
function gridVariables(count: number): CSSProperties {
  return Object.fromEntries(
    WAFFLE_RATIOS.flatMap((ratio) => {
      const { columns, rows } = waffleGrid(count, ratio);
      return [
        [`--c${ratio}`, columns],
        [`--r${ratio}`, rows]
      ];
    })
  );
}

export function Waffle({ marks }: { readonly marks: readonly (WaffleMark | 'ghost')[] }) {
  return (
    <div aria-hidden data-slot='waffle-area'>
      <div data-slot='waffle' style={gridVariables(marks.length)}>
        {marks.map((mark, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- 칸은 몇 번째인지가 전부인 그림이다.
          <span key={index} className={cn('rounded-[18%]', MARK[mark])} />
        ))}
      </div>
    </div>
  );
}

/** 아직 숫자가 없는 칸의 옅은 바탕 그림이다. */
export function GhostWaffle() {
  return <Waffle marks={Array.from({ length: 60 }, () => 'ghost' as const)} />;
}
