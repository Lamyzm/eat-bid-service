/** @module 책임: 두 값의 차이(%p)를 부호가 붙은 글로 만들고, 가까운 차례를 정할 때 쓸 정확한 차이를 구한다. 부동소수로 빼면 셋째 자리가 흔들린다. */
import { compareDecimals, decimalScale, scaledText, sumAtScale } from '@/shared/lib/decimal-sum';
import { formatPercentPointDelta } from '@/shared/lib/number-format';
import { shownGap } from '@/shared/lib/value-gap';

/** `value - base`다. 낮으면 앞에 `-`가 붙는다. 견주는 데만 쓰고, 적는 차이는 `gapBetween`이 정한다. */
export function subtractRates(value: string, base: string): string {
  const scale = decimalScale([value, base]);
  const units = sumAtScale([value], scale) - sumAtScale([base], scale);
  return units < BigInt(0) ? `-${scaledText(-units, scale)}` : scaledText(units, scale);
}

/** 다른 값인데 적힌 글은 같을 때의 차이다. `0.000%p`로 적으면 같은 값으로 읽힌다. */
export const TINY_GAP = '0.001%p 미만';

/** 서버가 준 차이의 글이다: `+0.012%p`, `−0.310%p`, 같으면 `0.000%p`, 다르지만 0.0005%p가 안 되면 `0.001%p 미만`이다. */
export function gapTextOf(gap: string): string {
  const text = formatPercentPointDelta(gap);
  return text === '0.000%p' && /[1-9]/u.test(gap) ? TINY_GAP : text;
}

/** 화면에 적힌 두 값을 뺀 글이다. 적힌 글은 같지만 다른 값이면 `0.001%p 미만`이다. */
export function gapBetween(value: string, base: string): string {
  const shown = shownGap(value, base);
  return !/[1-9]/u.test(shown) && compareDecimals(value, base) !== 0
    ? TINY_GAP
    : formatPercentPointDelta(shown);
}
