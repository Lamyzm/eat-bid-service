/** @module 책임: 그림 좌표를 위한 선형·로그 눈금 함수를 만든다. 값 → 화면 좌표와 그 반대를 한 쌍으로 준다. */

export interface Scale {
  /** 값 → 화면 좌표 */
  readonly toPixel: (value: number) => number;
  /** 화면 좌표 → 값(가장 가까운 점 찾기·hover 글에 쓴다) */
  readonly toValue: (pixel: number) => number;
}

type Pair = readonly [number, number];

export function linearScale(domain: Pair, range: Pair): Scale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  // 값이 하나뿐인 표본(d0 === d1)은 가운데에 둔다 — 0으로 나눠 NaN 좌표가 그림에 새지 않게.
  if (d0 === d1) {
    const middle = (r0 + r1) / 2;
    return { toPixel: () => middle, toValue: () => d0 };
  }
  const ratio = (r1 - r0) / (d1 - d0);
  return {
    toPixel: (value) => r0 + (value - d0) * ratio,
    toValue: (pixel) => d0 + (pixel - r0) / ratio
  };
}

/** 로그 눈금은 양수 값에만 뜻이 있다. 0 이하가 들어오면 지어내지 않고 오류로 알린다(기초금액 축처럼 늘 양수인 자리에서만 쓴다). */
export function logScale(domain: Pair, range: Pair): Scale {
  const [d0, d1] = domain;
  if (d0 <= 0 || d1 <= 0) throw new RangeError('로그 눈금의 범위는 양수여야 합니다.');
  const inner = linearScale([Math.log10(d0), Math.log10(d1)], range);
  return {
    toPixel: (value) => inner.toPixel(Math.log10(value)),
    toValue: (pixel) => 10 ** inner.toValue(pixel)
  };
}
