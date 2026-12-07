/**
 * @module 책임: 투찰률 그래프의 좌표계(세로 눈금, 달 칸 폭, 칸 안 날짜 위치, 연도 경계)를 정한다. 두 쓰임이 같은 축 규칙을 쓰게 한다.
 */
import type { Temporal } from '@eatbid/domain';

import type { Milli } from './rate-values';

/** 그림 좌표 폭이다. 판 안쪽 폭(1366 창에서 1160px)과 같게 두어 글자가 14px 그대로 나온다(시안 결과 v6). */
export const CHART_WIDTH = 1160;
/** 왼쪽 눈금·줄 이름 자리다. */
export const LEFT_GUTTER = 96;

export type YScale = {
  readonly top: number;
  readonly bottom: number;
  readonly low: Milli;
  readonly high: Milli;
  readonly ticks: readonly { readonly value: Milli; readonly y: number; readonly text: string }[];
  readonly y: (value: Milli) => number;
};

/** 값 폭에 맞는 눈금 간격(0.001%p 단위)이다. 0.2%p가 시안의 기본이고 폭이 넓어지면 성기게 한다. */
function tickStep(span: Milli): Milli {
  if (span <= 600) return 100;
  if (span <= 2_000) return 200;
  if (span <= 5_000) return 500;
  return 1_000;
}

/** 값들을 담는 세로축이다. 값이 하나뿐이어도 눈금 두 칸을 둔다. */
export function yScale(values: readonly Milli[], top: number, bottom: number): YScale {
  const min = values.length === 0 ? 89_000 : Math.min(...values);
  const max = values.length === 0 ? 90_000 : Math.max(...values);
  const step = tickStep(max - min);
  let low = Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  if (high - low < 2 * step) {
    low -= step;
    high = low + 3 * step;
  }
  if (min - low < step / 10) low -= step;
  if (high - max < step / 10) high += step;
  const y = (value: Milli) => bottom - ((value - low) / (high - low)) * (bottom - top);
  const ticks = [];
  for (let value = low; value <= high; value += step) {
    const whole = Math.floor(value / 1000);
    ticks.push({
      value,
      y: y(value),
      text: `${whole}.${String(Math.round((value - whole * 1000) / 100))}`
    });
  }
  return { top, bottom, low, high, ticks, y };
}

export type MonthColumn = {
  readonly key: string;
  readonly month: Temporal.PlainYearMonth;
  readonly x: number;
  readonly width: number;
  readonly center: number;
  /** `5월` 또는 칸이 좁으면 `5`. */
  readonly label: string;
  /** 연도가 바뀌는 첫 칸이면 왼쪽에 경계선을 긋는다(창의 첫 칸 제외). */
  readonly yearBoundary: boolean;
  /** 연도 줄 글자다. 그 해의 첫 칸에만 있다. 좁은 창의 첫 해가 한 칸뿐이면 옆 해 글자와 붙으므로 뺀다. */
  readonly yearLabel: string | null;
};

/** 달 수가 이보다 많으면 칸이 좁아 `월`을 빼고 숫자만 쓴다(24달). */
const SHORT_LABEL_MONTHS = 13;

export function monthColumns(
  months: readonly Temporal.PlainYearMonth[],
  right: number
): readonly MonthColumn[] {
  const width = (right - LEFT_GUTTER) / Math.max(months.length, 1);
  const short = months.length > SHORT_LABEL_MONTHS;
  return months.map((month, index) => {
    const yearStart = index === 0 || months[index - 1]!.year !== month.year;
    const segmentLength = months.filter((other) => other.year === month.year).length;
    const crowded = short && segmentLength < 2;
    const spansYears = months.some((other) => other.year !== months[0]!.year);
    const x = LEFT_GUTTER + index * width;
    return {
      key: month.toString(),
      month,
      x,
      width,
      center: x + width / 2,
      label: short ? String(month.month) : `${month.month}월`,
      yearBoundary: index > 0 && yearStart,
      yearLabel: spansYears && yearStart && !crowded ? `${month.year}년` : null
    };
  });
}

/** 칸 안에서 날짜 위치다. 칸 양끝 18%는 비워 이웃 달 점과 붙지 않게 한다. */
export function dayX(column: MonthColumn, date: Temporal.PlainDate): number {
  const span = Math.max(date.daysInMonth - 1, 1);
  return column.x + column.width * (0.18 + (0.64 * (date.day - 1)) / span);
}

/** 문자열 열쇠를 0~1로 고르게 흩는다(FNV-1a). 같은 공고는 언제 그려도 같은 자리에 놓인다. */
export function spread(key: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  // FNV는 마지막 글자 차이가 위 비트까지 고르게 퍼지지 않아 점이 양끝에 몰린다. murmur3 마무리로 섞는다.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 0xffffffff;
}
