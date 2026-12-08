/**
 * @module 책임: 장부 줄에서 센 두 수를 비율(분자·분모·"54.3%" 글)로 만드는 규칙 하나를 소유한다. 성적과 심화 분석이 같은 분수를 같은
 * %로 보이게 한다 — 반올림 방식이 화면마다 다르면 같은 업체가 두 화면에서 다른 %가 된다.
 */

export interface Ratio {
  /** 분모다. */
  readonly total: number;
  /** 분자다. */
  readonly part: number;
  /** "54.3%" 꼴이다. 분모가 0이면 null이다. */
  readonly percentText: string | null;
}

/** `part / total`을 %로 소수 첫째까지 보통 반올림한다. 정수로만 셈한다. */
export function ratioOf(part: number, total: number): Ratio {
  if (total === 0) return { total, part, percentText: null };
  const tenths = Math.floor((2000 * part + total) / (2 * total));
  return { total, part, percentText: `${Math.floor(tenths / 10)}.${tenths % 10}%` };
}
