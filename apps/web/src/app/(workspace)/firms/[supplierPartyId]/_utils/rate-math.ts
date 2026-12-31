/**
 * @module 책임: 계약이 주는 기초금액 대비 % 십진 문자열을 업체 상세 그림의 좌표로 옮긴다. 두 값의 차이를 적는 글은 `shared/lib/value-gap`이 맡는다.
 */

const SCALE = 4;

function units(value: string): bigint {
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(value.trim());
  if (match === null) throw new RangeError(`십진 문자열이 아니다: ${value}`);
  const [, sign = '', whole = '', fraction = ''] = match;
  const magnitude = BigInt(`${whole}${fraction.slice(0, SCALE).padEnd(SCALE, '0')}`);
  return sign === '-' ? -magnitude : magnitude;
}

/** 그림 좌표용 근삿값이다. 화면에 글로 내는 값은 이 수를 쓰지 않는다. */
export function rateNumber(value: string): number {
  return Number(units(value)) / 10 ** SCALE;
}
