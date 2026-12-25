/**
 * @module 책임: 이번 달 칸의 두 그림 — 닫힌 칸의 네모 그림과 펼친 달력 — 에서 점마다의 화면 자리를 읽는다. 자리는 CSS가 정하므로 다시 셈하지 않고 선 그림에서
 * 잰다. 달력의 점은 넉넉한 칸에서는 점 묶음, 낮은 칸에서는 비율 막대의 한 조각이다. 점의 차례와 격자는 `utils/dots.ts`가 정한다.
 */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useMemo } from 'react';

import type { Dot, DotPlace } from '@/shared/ui/expand-board/dot-flight';
import type { TileDotPlaces } from '@/shared/ui/expand-board/tile-dots';

import {
  dayGrid,
  dayRuns,
  dotCenter,
  dotsBox,
  DOT_SIZE,
  monthDots,
  type MonthDot
} from '../utils/dots';
import { openedCount, type MonthDays } from '../utils/month-results';

type Box = Omit<Dot, 'turn'>;

/** 날짜가 이른 점부터 떠나되, 같은 날의 점도 조금씩 차례를 둔다. */
const BY_DAY = 0.7;

/** 넣은 공고가 없는 달이거나 아직 읽지 못했으면 옮길 점이 없다. */
export function useResultDots(home: MyHomeV2Response | null): TileDotPlaces | undefined {
  const days = home?.thisMonth.kind === 'rows' ? home.thisMonth.days : undefined;
  return useMemo(() => (days === undefined ? undefined : resultDots(days)), [days]);
}

function resultDots(days: MonthDays): TileDotPlaces {
  const dots = monthDots(days);
  const dayOrder = new Map(days.map(({ day }, index) => [day, index / days.length]));
  const most = Math.max(1, ...days.map(({ figures }) => openedCount(figures)));
  const place = (anchor: Element, boxOf: (dot: MonthDot, index: number) => Box): DotPlace => ({
    kind: 'dots',
    anchor,
    dots: dots.map((dot, index) => ({
      ...boxOf(dot, index),
      turn: BY_DAY * (dayOrder.get(dot.day) ?? 0) + (1 - BY_DAY) * (dot.nth / most)
    }))
  });

  return {
    face(tile) {
      const waffle = tile.querySelector('[data-slot="waffle"]');
      const squares = [...(waffle?.children ?? [])];
      const boxes = squares.map((square) => square.getBoundingClientRect());
      // 다른 칸을 펼쳐 옆으로 밀려난 칸에는 그림이 없다.
      if (waffle === null || squares.length !== dots.length || !boxes[0]?.width)
        return { kind: 'none' };
      const colors = colorsBy(
        dots,
        (_, index) => getComputedStyle(squares[index]!).backgroundColor
      );
      // 네모의 모서리는 폭의 몇 %로 준다.
      const corner = Number.parseFloat(getComputedStyle(squares[0]!).borderTopLeftRadius) / 100;
      return place(waffle, ({ mark }, index) => {
        const { x, y, width, height } = boxes[index]!;
        return { x, y, width, height, radius: width * corner, color: colors.get(mark)! };
      });
    },
    full(tile) {
      const calendar = tile.querySelector<HTMLElement>('[data-slot="month-calendar"]');
      if (calendar === null) return { kind: 'waiting' };
      const cells = new Map(
        [...calendar.querySelectorAll<HTMLElement>('[data-day]')].map((cell) => [
          cell.dataset['day'],
          cell
        ])
      );
      const boxes = new Map<string, (nth: number) => Box>();
      for (const { day, figures } of days) {
        const cell = cells.get(day);
        const boxOf = cell === undefined ? null : readDay(cell, days, dayRuns(figures));
        if (boxOf !== null) boxes.set(day, boxOf);
      }
      const first = cells.get(dots[0]?.day);
      // 새 결과가 지난달 것이면 지난달을 열고, 달을 넘긴 채 닫을 수도 있다. 그때는 이번 달의 점이 갈 날이 없다.
      if (first === undefined || dots.some(({ day }) => !boxes.has(day))) return { kind: 'none' };
      return place(first, ({ day, nth }) => boxes.get(day)!(nth));
    }
  };
}

/** 결과마다의 색이다. 점마다 물으면 수백 번 스타일을 묻게 된다. */
function colorsBy(
  dots: readonly MonthDot[],
  colorOf: (dot: MonthDot, index: number) => string
): ReadonlyMap<MonthDot['mark'], string> {
  const colors = new Map<MonthDot['mark'], string>();
  for (const [index, dot] of dots.entries())
    if (!colors.has(dot.mark)) colors.set(dot.mark, colorOf(dot, index));
  return colors;
}

/** 하루의 `nth`째 점이 어디인지를 돌려준다. 점 묶음도 막대도 서지 않은 칸이면 null이다. */
function readDay(
  cell: HTMLElement,
  days: MonthDays,
  runs: ReturnType<typeof dayRuns>
): ((nth: number) => Box) | null {
  const drawing = cell.querySelector('[data-slot="calendar-day-dots"] > svg');
  const bar = cell.querySelector('[data-slot="calendar-day-mix"]');
  const grid = dayGrid(days);
  const runOf = (nth: number) => runs.findIndex(({ start, count }) => nth < start + count);
  const area = drawing?.getBoundingClientRect();
  if (drawing && grid !== null && area !== undefined && area.width > 0) {
    // 그림은 자리에 맞춰 왼쪽 아래에 선다(`preserveAspectRatio`). 칸이 낮으면 폭보다 높이가 먼저 찬다.
    const box = dotsBox(grid);
    const pitch = Math.min(area.width / box.width, area.height / box.height);
    const top = area.bottom - box.height * pitch;
    const size = pitch * DOT_SIZE;
    const colors = [...drawing.children].map((dots) => getComputedStyle(dots).stroke);
    return (nth) => {
      const [x, y] = dotCenter(grid, nth);
      return {
        x: area.x + x * pitch - size / 2,
        y: top + y * pitch - size / 2,
        width: size,
        height: size,
        radius: size / 2,
        color: colors[runOf(nth)]!
      };
    };
  }
  if (bar === null) return null;
  const parts = [...bar.children].map((part) => ({
    box: part.getBoundingClientRect(),
    color: getComputedStyle(part).backgroundColor
  }));
  return (nth) => {
    const index = runOf(nth);
    const { start, count } = runs[index]!;
    const { box, color } = parts[index]!;
    const width = box.width / count;
    return {
      x: box.x + width * (nth - start),
      y: box.y,
      width,
      height: box.height,
      radius: 0,
      color
    };
  };
}
