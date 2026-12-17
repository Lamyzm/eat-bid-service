/**
 * @module 책임: 계약이 주는 기초금액 대비 % 십진 문자열(소수 넷까지) 사이의 차이를 Number를 거치지 않고 정확히 구한다. 업체 상세의 `낙찰과 차이`·
 * `하한보다 N%p 아래`가 쓴다.
 */

const SCALE = 4;
const ZERO = BigInt(0);

function units(value: string): bigint {
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(value.trim());
  if (match === null) throw new RangeError(`십진 문자열이 아니다: ${value}`);
  const [, sign = '', whole = '', fraction = ''] = match;
  const magnitude = BigInt(`${whole}${fraction.slice(0, SCALE).padEnd(SCALE, '0')}`);
  return sign === '-' ? -magnitude : magnitude;
}

function text(scaled: bigint): string {
  const negative = scaled < ZERO;
  const digits = (negative ? -scaled : scaled).toString().padStart(SCALE + 1, '0');
  return `${negative ? '-' : ''}${digits.slice(0, -SCALE)}.${digits.slice(-SCALE)}`;
}

/** `left − right`를 소수 넷 십진 문자열로 낸다. */
export function rateDifference(left: string, right: string): string {
  return text(units(left) - units(right));
}

/** 두 값을 견준다. 왼쪽이 작으면 음수다. */
export function compareRate(left: string, right: string): number {
  const difference = units(left) - units(right);
  return difference < ZERO ? -1 : difference > ZERO ? 1 : 0;
}

/** 그림 좌표용 근삿값이다. 화면에 글로 내는 값은 이 수를 쓰지 않는다. */
export function rateNumber(value: string): number {
  return Number(units(value)) / 10 ** SCALE;
}
