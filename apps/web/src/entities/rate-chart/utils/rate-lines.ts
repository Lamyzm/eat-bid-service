/**
 * @module 책임: 심화 분석 쓰임의 달 평균 선(낙찰 투찰률·내가 넣은 값·하한선)과 하한선 범위 띠, 선 끝 이름 자리를 정한다. 빈 달은 선을
 * 끊고 표본 적은 달은 속 빈 점으로 구별한다.
 */
import { bandWidthOf } from './rate-marks';
import type { RateMonth } from './rate-months';
import type { MonthColumn, YScale } from './rate-scale';

export type Band = {
  readonly key: string;
  readonly x: number;
  readonly width: number;
  readonly y1: number;
  readonly y2: number;
};
export type Segment = {
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  readonly sparse: boolean;
};
export type AverageLine = {
  readonly key: 'winning' | 'mine' | 'floor';
  readonly segments: readonly Segment[];
  readonly markers: readonly {
    readonly x: number;
    readonly y: number;
    readonly sparse: boolean;
    readonly key: string;
  }[];
};
export type EndLabel = {
  readonly key: string;
  readonly text: string;
  readonly anchor: readonly [number, number];
  readonly y: number;
};

/** 공고가 이보다 적은 달의 평균은 속 빈 점과 점선으로 그린다(표본 적은 달). */
const SPARSE_MONTH = 5;

/** 달마다 하한선 가장 낮은 값~가장 높은 값 띠다. 공고 없는 달은 띠가 없다. */
export function floorBands(columns: readonly MonthColumn[], months: readonly RateMonth[], scale: YScale): Band[] {
  return months.flatMap((month, index) => {
    if (month.floor === null) return [];
    const column = columns[index]!;
    const width = bandWidthOf(column);
    return [{ key: column.key, x: column.center - width / 2, width, y1: scale.y(month.floor.high), y2: scale.y(month.floor.low) }];
  });
}

export function averageLine(
  key: AverageLine['key'],
  columns: readonly MonthColumn[],
  months: readonly RateMonth[],
  scale: YScale
): AverageLine {
  const points = months.map((month, index) => {
    const value =
      key === 'winning'
        ? month.winningAverage
        : key === 'mine'
          ? month.mineAverage
          : (month.floor?.average ?? null);
    const count = key === 'mine' ? (month.mine?.submitted ?? 0) : month.noticeCount;
    return value === null || (key === 'mine' && month.mine === null)
      ? null
      : {
          key: `${key}-${columns[index]!.key}`,
          x: columns[index]!.center,
          y: scale.y(value),
          sparse: count < SPARSE_MONTH
        };
  });
  const segments: Segment[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    // 빈 달은 0으로 잇지 않고 선을 끊는다.
    if (from && to)
      segments.push({ from: [from.x, from.y], to: [to.x, to.y], sparse: from.sparse || to.sparse });
  }
  return { key, segments, markers: points.filter((point) => point !== null) };
}

const END_LABEL_TEXT = {
  winning: '낙찰 투찰률 평균',
  mine: '내가 넣은 값 평균',
  floor: '하한선 평균'
} as const;

/** 선 끝 이름이다. 서로 20px 안으로 붙지 않게 아래로 편다. */
export function endLabels(
  lines: readonly AverageLine[],
  bands: readonly Band[],
  scale: YScale
): EndLabel[] {
  const requests: EndLabel[] = lines.flatMap((line): EndLabel[] => {
    const last = line.markers.at(-1);
    return last
      ? [
          {
            key: line.key,
            text: END_LABEL_TEXT[line.key],
            anchor: [last.x, last.y] as const,
            y: last.y
          }
        ]
      : [];
  });
  const band = bands.at(-1);
  if (band) {
    const anchorY = band.y2 - (band.y2 - band.y1) * 0.15;
    requests.push({
      key: 'band',
      text: '하한선 범위',
      anchor: [band.x + band.width, anchorY] as const,
      y: anchorY
    });
  }
  const sorted = requests.toSorted((first, second) => first.y - second.y);
  for (let index = 1; index < sorted.length; index += 1) {
    const minimum = sorted[index - 1]!.y + 20;
    if (sorted[index]!.y < minimum) sorted[index] = { ...sorted[index]!, y: minimum };
  }
  const overflow = (sorted.at(-1)?.y ?? 0) - scale.bottom;
  return overflow > 0 ? sorted.map((label) => ({ ...label, y: label.y - overflow })) : sorted;
}
