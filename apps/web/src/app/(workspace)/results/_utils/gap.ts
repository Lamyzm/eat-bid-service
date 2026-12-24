/** @module 책임: 두 값의 차이(%p)를 소수 그대로 빼서 부호가 붙은 글로 만든다. 부동소수로 빼면 셋째 자리가 흔들린다. */
import { decimalScale, scaledText, sumAtScale } from '@/shared/lib/decimal-sum';
import { formatPercentPointDelta } from '@/shared/lib/number-format';

/** `value - base`다. 낮으면 앞에 `-`가 붙는다. */
export function subtractRates(value: string, base: string): string {
  const scale = decimalScale([value, base]);
  const units = sumAtScale([value], scale) - sumAtScale([base], scale);
  return units < BigInt(0) ? `-${scaledText(-units, scale)}` : scaledText(units, scale);
}

/** 다른데도 셋째 자리에서 0이 되는 차이다. `0.000%p`로 적으면 같은 값으로 읽힌다. */
export const TINY_GAP = '0.001%p 미만';

/** `+0.012%p`, `−0.310%p`, 같으면 `0.000%p`, 다르지만 0.0005%p가 안 되면 `0.001%p 미만`이다. */
export function gapTextOf(gap: string): string {
  const text = formatPercentPointDelta(gap);
  return text === '0.000%p' && /[1-9]/u.test(gap) ? TINY_GAP : text;
}

export function gapBetween(value: string, base: string): string {
  return gapTextOf(subtractRates(value, base));
}
