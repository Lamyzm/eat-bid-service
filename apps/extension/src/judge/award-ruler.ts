/**
 * @module 책임: 지난 낙찰 눈금자에서 점, 이름표, 기준 표지, 눈금이 놓일 가로 자리(px)를 칸의 폭에서 셈하는 규칙을 소유한다. 이름표가 겹치면 서로
 * 밀어내되 점은 제 값 자리에 그대로 둔다 — 점의 자리는 값이고 이름표의 자리는 읽기 위한 것이다.
 */
import { milliRate } from './value-gap';

/** 양 끝 이름표가 잘리지 않게 남기는 폭이다. 이름표 하나의 절반쯤이다. */
const EDGE = 23;

export interface RulerInput {
  readonly width: number;
  readonly percents: readonly string[];
  readonly base: string | null;
  /** 이름표끼리 떨어질 폭이다. 달만 쓰면 좁고 값까지 쓰면 넓다. */
  readonly labelGap: number;
  /** 기준 표지의 폭이다. */
  readonly flagWidth: number;
}

export interface RulerLayout {
  /** 넣은 차례 그대로다. `x`는 점, `label`은 이름표 가운데다. */
  readonly points: readonly { readonly x: number; readonly label: number }[];
  /** `x`는 기준 값의 자리, `flag`는 표지의 가운데다. */
  readonly base: { readonly x: number; readonly flag: number } | null;
  readonly ticks: readonly { readonly x: number; readonly major: boolean }[];
}

/** 이웃한 이름표를 최소 간격까지 반씩 민다. 칸 끝에 닿으면 안쪽 것이 마저 밀린다. */
function spread(centers: readonly number[], gap: number, from: number, to: number): readonly number[] {
  const placed = [...centers];
  // 다섯 개를 다 놓을 폭이 안 되면 고르게 나눈 폭까지만 벌린다. 그러지 않으면 밀기가 끝나지 않는다.
  const step = placed.length > 1 ? Math.min(gap, (to - from) / (placed.length - 1)) : gap;
  for (let index = 0; index < placed.length; index += 1) placed[index] = Math.max(placed[index] ?? from, index === 0 ? from : (placed[index - 1] ?? from) + step);
  for (let index = placed.length - 1; index >= 0; index -= 1) placed[index] = Math.min(placed[index] ?? to, index === placed.length - 1 ? to : (placed[index + 1] ?? to) - step);
  // 앞의 한 번은 오른쪽으로만 민다. 제자리에서 멀어진 만큼을 반씩 나눠 가운데로 돌린다.
  const shift = placed.reduce((sum, value, index) => sum + ((centers[index] ?? value) - value), 0) / (placed.length || 1);
  const first = placed[0] ?? from;
  const last = placed.at(-1) ?? to;
  const allowed = Math.max(from - first, Math.min(to - last, shift));
  return placed.map((value) => value + allowed);
}

export function rulerLayout({ width, percents, base, labelGap, flagWidth }: RulerInput): RulerLayout {
  const milli = percents.map(milliRate);
  const all = base === null ? milli : [...milli, milliRate(base)];
  const low = Math.min(...all);
  const high = Math.max(...all);
  const flat = high === low;
  const scale = flat ? 0 : (width - 2 * EDGE) / (high - low);
  const at = (value: number) => (flat ? width / 2 : EDGE + (value - low) * scale);

  const order = milli.map((value, index) => ({ index, x: at(value) })).sort((left, right) => left.x - right.x);
  const labels = spread(order.map(({ x }) => x), labelGap, EDGE - 1, width - EDGE + 1);
  const points = milli.map((value) => ({ x: at(value), label: at(value) }));
  order.forEach(({ index, x }, place) => { points[index] = { x, label: labels[place] ?? x }; });

  // 눈금은 0.1%p가 9px보다 넓으면 0.1, 아니면 0.5 간격이고 0.5마다 길다.
  const step = scale * 100 > 9 ? 100 : 500;
  const ticks: { x: number; major: boolean }[] = [];
  if (!flat) {
    for (let value = Math.ceil((low - EDGE / scale) / step) * step; value < high + EDGE / scale; value += step) ticks.push({ x: at(value), major: value % 500 === 0 });
  }
  const x = base === null ? null : at(milliRate(base));
  return {
    points,
    base: x === null ? null : { x, flag: Math.max(flagWidth / 2, Math.min(width - flagWidth / 2, x)) },
    ticks,
  };
}
