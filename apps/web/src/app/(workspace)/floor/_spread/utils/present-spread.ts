/**
 * @module 책임: 지역 공고의 낙찰 값과 하한선을 0.1%p 구간마다 몇 건인지로 센다. 구간 경계는 아래 값 포함·위 값 제외다.
 *
 * 값은 그래프와 같은 천분의 일 정수(`milliOf`)로만 나눈다 — 소수로 나누면 경계 값이 칸을 넘나든다(AGENTS 15).
 */
import { milliOf, milliText, type RateNotice } from '@/entities/rate-chart/utils/rate-values';

/** 구간 폭이다(0.1%p). */
const STEP = 100;

export interface SpreadBin {
  readonly key: string;
  /** `89.9~90.0` 꼴이다. */
  readonly range: string;
  readonly count: number;
}

export interface Spread {
  readonly total: number;
  readonly bins: readonly SpreadBin[];
  readonly peak: number;
}

const tenth = (value: number) => milliText(value).slice(0, -2);

export function spreadOf(values: readonly number[]): Spread {
  if (values.length === 0) return { total: 0, bins: [], peak: 0 };
  const low = Math.floor(Math.min(...values) / STEP) * STEP;
  const high = Math.floor(Math.max(...values) / STEP) * STEP;
  const bins: SpreadBin[] = [];
  for (let start = low; start <= high; start += STEP) {
    bins.push({
      key: String(start),
      range: `${tenth(start)}~${tenth(start + STEP)}`,
      count: values.filter((value) => value >= start && value < start + STEP).length
    });
  }
  return { total: values.length, bins, peak: Math.max(...bins.map((bin) => bin.count)) };
}

export function winningSpread(notices: readonly RateNotice[]): Spread {
  return spreadOf(
    notices.flatMap((notice) => (notice.winning === null ? [] : [milliOf(notice.winning)]))
  );
}

export function floorSpread(notices: readonly RateNotice[]): Spread {
  return spreadOf(notices.map((notice) => milliOf(notice.floor)));
}
