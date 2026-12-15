/**
 * @module 책임: 학교 상세의 % 값·%p 차이를 Number 없이 다루는 십진 셈(빼기·견주기·가운데값)과 그림 좌표로 옮기기를 한 곳에 둔다.
 *
 * 계약 값은 십진 문자열이다(AGENTS 15). 가운데값·차이를 Number로 구하면 소수 셋째 자리가 흔들려 표와 그림이 다른 숫자를 낸다. 그림
 * 좌표만 마지막에 Number로 옮긴다(`plotNumber`). 공고 상세(`auctions/[auctionId]/_utils/decimal.ts`)와 같은 규칙의 사본이며, 세 화면째가
 * 쓰면 `shared/lib`로 올린다(route 사사 파일은 다른 화면이 import할 수 없다).
 */

const SCALE = 4;

/** "-0.0250"을 `SCALE` 자리 정수 계수로 바꾼다. 자리가 더 길면 0에서 먼 쪽으로 반올림한다. */
function toUnits(text: string, scale = SCALE): bigint {
  const trimmed = text.trim();
  const negative = trimmed.startsWith('-');
  const body = trimmed.replace(/^[+-]/, '');
  const [whole = '0', fraction = ''] = body.split('.');
  const kept = BigInt(`${whole}${fraction.slice(0, scale).padEnd(scale, '0')}`);
  const rounded = (fraction[scale] ?? '0') >= '5' ? kept + BigInt(1) : kept;
  return negative ? -rounded : rounded;
}

/** 정수 계수를 십진 문자열로 되돌린다(쉼표 없음, 빼기는 `-`). 표기 꼴은 `number-format`이 맡는다. */
function fromUnits(units: bigint, scale: number): string {
  const negative = units < BigInt(0);
  const digits = (negative ? -units : units).toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const text = scale === 0 ? whole : `${whole}.${digits.slice(-scale)}`;
  return negative ? `-${text}` : text;
}

/** `left − right`(%p, 소수 넷째)다. */
export function differenceOf(left: string, right: string): string {
  return fromUnits(toUnits(left) - toUnits(right), SCALE);
}

export function compareDecimal(left: string, right: string): number {
  const difference = toUnits(left) - toUnits(right);
  return difference === BigInt(0) ? 0 : difference < BigInt(0) ? -1 : 1;
}

/** 가운데값이다. 짝수 개면 가운데 둘의 평균이라 한 자리 더 둔다(소수 다섯째). 값이 없으면 null이다. */
export function medianOf(values: readonly string[]): string | null {
  if (values.length === 0) return null;
  const sorted = values
    .map((value) => toUnits(value))
    .toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? BigInt(0);
  if (sorted.length % 2 === 1) return fromUnits(upper * BigInt(10), SCALE + 1);
  const lower = sorted[middle - 1] ?? upper;
  return fromUnits((lower + upper) * BigInt(5), SCALE + 1);
}

/** 그림 좌표로만 쓴다. 표·글에 보이는 숫자는 이 값을 거치지 않는다. */
export function plotNumber(text: string): number {
  return Number(text);
}
