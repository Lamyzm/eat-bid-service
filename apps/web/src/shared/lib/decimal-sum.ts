/**
 * @module 책임: 계약이 주는 정확한 십진 문자열들을 Number를 거치지 않고 더해 천 단위로 끊은 표시 문자열로 바꾸고, 두 값의 차이와 크기를 견준다.
 *
 * 표시용 합계라도 Number로 더하면 95.0이 95.00000000000001이 된다. 같은 자릿수의 정수로 바꿔 더하면 비교·정렬도 정확하다.
 * web 빌드 대상이 ES2020 미만이라 BigInt 리터럴 대신 생성자로 만든다.
 */
import { groupDigits } from './number-format';

/** 값들 가운데 가장 긴 소수 자릿수다. 서로 다른 자릿수의 값을 같은 단위로 더하려고 쓴다. */
export function decimalScale(values: readonly string[]): number {
  return Math.max(0, ...values.map((value) => (value.split('.')[1] ?? '').length));
}

/** 값들을 `scale` 자릿수의 정수 단위로 바꿔 더한다. */
export function sumAtScale(values: readonly string[], scale: number): bigint {
  return values.reduce((sum, value) => {
    const [whole, fraction = ''] = value.split('.');
    return sum + BigInt(whole + fraction.padEnd(scale, '0'));
  }, BigInt(0));
}

/** `scale` 자릿수 정수 단위를 천 단위 쉼표가 붙은 십진 문자열로 되돌린다. */
export function scaledText(units: bigint, scale: number): string {
  const digits = units.toString().padStart(scale + 1, '0');
  const whole = groupDigits(digits.slice(0, digits.length - scale));
  return scale === 0 ? whole : `${whole}.${digits.slice(-scale)}`;
}

/** `left − right`를 부호가 있는 십진 문자열로 낸다. 표기 꼴(`+0.191%p`)은 `number-format`이 맡는다. */
export function decimalDifference(left: string, right: string): string {
  const scale = decimalScale([left, right]);
  const units = sumAtScale([left], scale) - sumAtScale([right], scale);
  const negative = units < BigInt(0);
  const digits = (negative ? -units : units).toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const text = scale === 0 ? whole : `${whole}.${digits.slice(-scale)}`;
  return negative ? `-${text}` : text;
}

/** 두 값의 크기 차례다(작은 값부터 세우는 정렬에 쓴다). */
export function compareDecimals(left: string, right: string): number {
  const scale = decimalScale([left, right]);
  const units = sumAtScale([left], scale) - sumAtScale([right], scale);
  return units === BigInt(0) ? 0 : units < BigInt(0) ? -1 : 1;
}
