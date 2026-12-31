/** @module 책임: 이름표 한 장의 꼴을 만든다. 이름과 값의 글자 크기, 하한과 차이처럼 자리가 정해진 이름표를 맡고, 서로 피하는 일은 `labels`가 한다. */
import type { FontOf, Rect } from '@/app/(workspace)/openings/_utils/brush';

import type { Geometry } from './geometry';
import { coversPoint, type Obstacle } from './label-place';
import type { Replay } from './replay-model';
import { wonText } from './won';

export type LabelTone = 'ink' | 'award' | 'mine' | 'recommended';

/** 한 줄의 글이다. 이름과 값이 나란한 줄은 값이 더 크다. */
export interface LabelLine {
  readonly text: string;
  readonly value: string | null;
  readonly font: string;
  readonly valueFont: string;
  /** 값이 시작하는 자리다. */
  readonly valueAt: number;
  readonly width: number;
  readonly height: number;
}

export interface Label extends Rect {
  readonly key: LabelKey;
  readonly tone: LabelTone;
  readonly lines: readonly LabelLine[];
  readonly alignRight: boolean;
  /** 잇는 선이 시작하는 점이다. */
  readonly from: { readonly x: number; readonly y: number; readonly radius: number };
}

export type LabelKey = 'floor' | 'award' | 'mine' | 'runner-up' | 'recommended' | 'picked' | 'gap';

const LINE = { pair: 22, floor: 23, note: 18, gap: 7 };

export const sizeOf = (lines: readonly LabelLine[]) => ({
  width: Math.max(...lines.map(({ width }) => width)),
  height: lines.reduce((sum, { height }) => sum + height, 0)
});

export type Measure = (text: string, font: string) => number;

export function lineMaker(font: FontOf, measure: Measure, unit: number) {
  const single = (text: string, face: string, height: number): LabelLine => ({
    text,
    value: null,
    font: face,
    valueFont: face,
    valueAt: 0,
    width: measure(text, face),
    height: height * unit
  });
  return {
    pair: (name: string, value: string): LabelLine => {
      const [small, large] = [font(700, 14), font(800, 17)];
      const valueAt = measure(name, small) + LINE.gap * unit;
      return {
        text: name,
        value,
        font: small,
        valueFont: large,
        valueAt,
        width: valueAt + measure(value, large),
        height: LINE.pair * unit
      };
    },
    note: (text: string) => single(text, font(700, 14), LINE.note),
    floor: (text: string) => single(text, font(800, 17), LINE.floor)
  };
}

export type LineMaker = ReturnType<typeof lineMaker>;

/** 하한 이름표는 늘 왼쪽 끝에 있다. 아래에 자리가 없거나 거기에 내 점이나 낙찰의 점이 있을 때만 선 위로 간다. */
export function floorLabelOf(
  {
    replay: { floor },
    geometry: { plot, unit }
  }: { readonly replay: Replay; readonly geometry: Geometry },
  line: LineMaker,
  at: number,
  withWon: boolean,
  points: readonly Obstacle[]
): Label {
  const text = `하한 ${floor.rate.text}`;
  const made = line.floor(withWon ? `${text}, ${wonText(floor.won)}` : text);
  const { width, height } = made;
  const above = { x: plot.x + 2 * unit, y: at - 30 * unit, width, height };
  const under = { ...above, y: at + 7 * unit };
  const hasRoom = at + 32 * unit < plot.y + plot.height + 8 * unit;
  const isBetterAbove =
    coversPoint(under, 'floor', points, 0) && !coversPoint(above, 'floor', points, 0);
  return {
    key: 'floor',
    tone: 'ink',
    lines: [made],
    alignRight: false,
    ...(hasRoom && !isBetterAbove ? under : above),
    // 선 바로 곁이라 잇는 선을 긋지 않는다.
    from: { x: plot.x + 10 * unit, y: at, radius: 40 * unit }
  };
}

/** 내 값에서 내려온 선의 곁에 적는 차이다. 오른쪽이 먼저이고, 양쪽 모두 자리가 없거나 남의 점을 덮으면 null이다. */
export function gapLabel(
  line: LabelLine,
  at: { readonly x: number; readonly y: number },
  to: number,
  { plot, restWidth, unit }: Geometry,
  points: readonly Obstacle[]
): Label | null {
  const { width, height } = line;
  const middle = (at.y + to) / 2;
  const place = [at.x + 9 * unit, at.x - 9 * unit - width]
    .map((x) => ({ x, y: middle - height / 2, width, height }))
    .find(
      (rect) =>
        rect.x >= plot.x &&
        rect.x + width + unit < plot.x + restWidth &&
        !coversPoint(rect, 'mine', points, 4 * unit)
    );
  if (place === undefined) return null;
  return {
    key: 'gap',
    tone: 'mine',
    lines: [line],
    alignRight: false,
    ...place,
    from: { x: place.x, y: middle, radius: 10 * unit }
  };
}
