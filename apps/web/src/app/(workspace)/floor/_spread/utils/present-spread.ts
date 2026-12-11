/**
 * @module 책임: 지역 공고의 낙찰 값과 하한선을 0.1%p 구간마다 몇 건인지로 센다. 구간 경계는 아래 값 포함·위 값 제외다.
 *
 * 값은 그래프와 같은 천분의 일 정수(`milliOf`)로만 나눈다 — 소수로 나누면 경계 값이 칸을 넘나든다(AGENTS 15).
 *
 * 구간이 많으면(`dense`) 칸 하나가 글자보다 좁아진다. 그때는 눈금을 정수 %에만 두고 막대 위 건수를 감춘다 — 글자가 겹치거나 화면을
 * 옆으로 밀지 않게 한다(#822). 건수는 숨은 표와 막대의 풍선 글이 그대로 말한다.
 */
import { milliOf, milliText, type RateNotice } from '@/entities/rate-chart/utils/rate-values';

/** 구간 폭이다(0.1%p). */
const STEP = 100;

/**
 * 이 수를 넘는 구간은 칸마다 눈금·건수 글자를 둘 폭이 없다고 본다. 1366 폭 판(축 약 1245px)에서 "88.5" 눈금은 약 37구간부터
 * 겹친다. 판이 더 좁은 창도 있어 여유를 두고 24로 잡는다.
 */
const DENSE_BINS = 24;

/** 정수 % 경계다(천분의 일 정수). */
const WHOLE = 1000;

export interface SpreadBin {
  readonly key: string;
  /** `89.9~90.0` 꼴이다. */
  readonly range: string;
  readonly count: number;
  /** 아래 눈금 글자다. 구간이 많으면 정수 %에만 있고 나머지는 `null`이다. */
  readonly tick: string | null;
}

export interface Spread {
  readonly total: number;
  readonly bins: readonly SpreadBin[];
  readonly peak: number;
  /** 구간이 많아 막대 위 건수를 감추고 눈금을 솎는다. */
  readonly dense: boolean;
}

const tenth = (value: number) => milliText(value).slice(0, -2);

export function spreadOf(values: readonly number[]): Spread {
  if (values.length === 0) return { total: 0, bins: [], peak: 0, dense: false };
  const low = Math.floor(Math.min(...values) / STEP) * STEP;
  const high = Math.floor(Math.max(...values) / STEP) * STEP;
  const dense = (high - low) / STEP + 1 > DENSE_BINS;
  const bins: SpreadBin[] = [];
  for (let start = low; start <= high; start += STEP) {
    bins.push({
      key: String(start),
      range: `${tenth(start)}~${tenth(start + STEP)}`,
      count: values.filter((value) => value >= start && value < start + STEP).length,
      tick: dense && start % WHOLE !== 0 ? null : tenth(start)
    });
  }
  return { total: values.length, bins, peak: Math.max(...bins.map((bin) => bin.count)), dense };
}

export function winningSpread(notices: readonly RateNotice[]): Spread {
  return spreadOf(
    notices.flatMap((notice) => (notice.winning === null ? [] : [milliOf(notice.winning)]))
  );
}

export function floorSpread(notices: readonly RateNotice[]): Spread {
  return spreadOf(notices.map((notice) => milliOf(notice.floor)));
}
