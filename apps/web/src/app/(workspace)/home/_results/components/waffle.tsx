/**
 * @module 책임: 이번 달 공고를 한 칸에 하나씩 채운 네모 그림을 그린다. 몇 열로 세울지는 자리의 가로세로 비에 맞춰 `results.css`가 고른다. 숫자는 칸의 글과
 * 범례가 말하므로 읽기 도구에서 숨긴다.
 */
'use client';

import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';

import { useFreshPicture } from '../hooks/use-fresh-picture';
import { WAFFLE_RATIOS, waffleGrid, type WaffleMark } from '../utils/waffle';
import './results.css';

/** 칸이 이보다 많으면 칸이 작아지므로 사이도 좁힌다. */
const DENSE = 200;

const MARK: Readonly<Record<WaffleMark | 'ghost', string>> = {
  won: 'bg-tile-won',
  above: 'bg-tile-mark',
  below: 'bg-tile-track',
  ghost: 'bg-tile-line'
};

/** 비율마다의 열과 줄 수를 CSS 변수로 싣는다(`--c440`·`--r440`은 4.4:1 자리의 것이다). */
function gridVariables(count: number): CSSProperties {
  return Object.fromEntries(
    WAFFLE_RATIOS.flatMap((ratio) => {
      const { columns, rows } = waffleGrid(count, ratio / 100);
      return [
        [`--c${ratio}`, columns],
        [`--r${ratio}`, rows]
      ];
    })
  );
}

interface WaffleProps {
  readonly marks: readonly (WaffleMark | 'ghost')[];
  /** 방금 늘어난 칸이다. 가운데서부터 제 색으로 채워진다. */
  readonly filling?: ReadonlySet<number>;
  readonly onFilled?: () => void;
}

export function Waffle({ marks, filling, onFilled }: WaffleProps) {
  const isDense = marks.length > DENSE;
  const variables = gridVariables(marks.length);
  const grid = [isDense, ...Object.values(variables)].join();
  const picture = useFreshPicture(grid);
  return (
    <div aria-hidden data-slot='waffle-area'>
      {/* 줄이 다 차면 열 수가 바뀌어 네모가 모두 새 자리에 선다. 있던 네모를 옮기면 화면이 밀리므로 그림을 새로 세운다. */}
      <div
        key={grid}
        ref={picture}
        data-slot='waffle'
        data-dots
        data-dense={isDense}
        style={variables}
        onAnimationEnd={onFilled}
      >
        {marks.map((mark, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- 칸은 몇 번째인지가 전부인 그림이다.
          <span
            key={index}
            data-filling={filling?.has(index) || undefined}
            className={cn('rounded-[18%]', MARK[mark])}
          />
        ))}
      </div>
    </div>
  );
}

/** 아직 숫자가 없는 칸의 옅은 바탕 그림이다. */
export function GhostWaffle() {
  return <Waffle marks={Array.from({ length: 60 }, () => 'ghost' as const)} />;
}
