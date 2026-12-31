/** @module 책임: 서버가 준 차이(%p)를 부호가 붙은 글로 만들고, 가까운 차례를 정할 때 쓸 정확한 차이를 구한다. 부동소수로 빼면 셋째 자리가 흔들린다. */
import { decimalScale, scaledText, sumAtScale } from '@/shared/lib/decimal-sum';
import { formatPercentPointDelta } from '@/shared/lib/number-format';
import { TINY_GAP } from '@/shared/lib/value-gap';

/** `value - base`다. 낮으면 앞에 `-`가 붙는다. 견주는 데만 쓰고, 적는 차이는 `shared/lib/value-gap`의 `gapBetween`이 정한다. */
export function subtractRates(value: string, base: string): string {
  const scale = decimalScale([value, base]);
  const units = sumAtScale([value], scale) - sumAtScale([base], scale);
  return units < BigInt(0) ? `-${scaledText(-units, scale)}` : scaledText(units, scale);
}

/** 서버가 준 차이의 글이다: `+0.012%p`, `−0.310%p`, 같으면 `0.000%p`, 다르지만 0.0005%p가 안 되면 `0.001%p 미만`이다. */
export function gapTextOf(gap: string): string {
  const text = formatPercentPointDelta(gap);
  return text === '0.000%p' && /[1-9]/u.test(gap) ? TINY_GAP : text;
}
