/**
 * @module 책임: 값 배정 줄에서 받은 순서의 건수, 저장한 기대 낙찰의 평균과 첫 번째였을 때와 견준 증감, 가장 많이 받은 지역을 세는 계산을 소유한다(#1395).
 *
 * 기대 낙찰은 배정할 때 저장한 값만 읽는다. 여기서 다시 계산하면 고객이 받은 때의 기대와 다른 수를 운영자에게 보인다.
 */

/** 저장한 기대 낙찰의 소수 자릿수에 맞춘 정수 배율이다. */
const STORED_SCALE = 10n ** 8n;
/** 공개 비율은 소수 여섯째 자리까지다. */
const PUBLIC_DIGITS = 6;

/** 기대 낙찰(0~1)을 소수 여덟째 자리 정수로 옮긴 값이다. */
export type StoredWinRatio = bigint;

export interface OrderedExpectation {
  readonly sequence: number;
  readonly expected: StoredWinRatio | null;
  readonly firstExpected: StoredWinRatio | null;
}

export interface OrderCounts {
  readonly first: number;
  readonly second: number;
  readonly thirdOrLater: number;
}

export interface ExpectationSummary {
  readonly comparedCount: number;
  readonly missingCount: number;
  /** 소수 여섯째 자리 비율 글자다. */
  readonly winRatio: string | null;
  readonly firstWinRatio: string | null;
  readonly changePercent: number | null;
}

/** 저장 글자(`0.02310000`)를 정수로 옮긴다. 저장 자릿수보다 길면 던진다. */
export function storedWinRatio(text: string): StoredWinRatio {
  const matched = /^([01])(?:\.([0-9]{1,8}))?$/.exec(text);
  if (matched === null) throw new TypeError(`저장한 기대 낙찰을 읽을 수 없다: ${text}`);
  return BigInt(`${matched[1]}${(matched[2] ?? "").padEnd(8, "0")}`);
}

export function winRatioText(value: StoredWinRatio): string {
  const divisor = STORED_SCALE / 10n ** BigInt(PUBLIC_DIGITS);
  const digits = rounded(value, divisor).toString().padStart(PUBLIC_DIGITS + 1, "0");
  return `${digits.slice(0, -PUBLIC_DIGITS)}.${digits.slice(-PUBLIC_DIGITS)}`;
}

/** 첫 번째로 받았을 때와 견준 기대 낙찰의 증감(%)을 가까운 정수로 옮긴다. 첫 번째 기대가 0이면 견줄 수 없어 null이다. */
export function changePercentOf(expected: StoredWinRatio, firstExpected: StoredWinRatio): number | null {
  if (firstExpected === 0n) return null;
  const difference = (expected - firstExpected) * 100n;
  const size = Number(rounded(difference < 0n ? -difference : difference, firstExpected));
  // `-0`을 내면 화면의 부호가 갈린다.
  return size === 0 ? 0 : difference < 0n ? -size : size;
}

export function orderCountsOf(lines: readonly OrderedExpectation[]): OrderCounts {
  const first = lines.filter((line) => line.sequence === 1).length;
  const second = lines.filter((line) => line.sequence === 2).length;
  return { first, second, thirdOrLater: lines.length - first - second };
}

/** 두 기대가 모두 있는 줄만 평균에 넣는다. 한쪽만 있는 줄을 넣으면 두 평균이 서로 다른 공고를 센다. */
export function expectationOf(lines: readonly OrderedExpectation[]): ExpectationSummary {
  let count = 0;
  let expected = 0n;
  let first = 0n;
  for (const line of lines) {
    if (line.expected === null || line.firstExpected === null) continue;
    count += 1;
    expected += line.expected;
    first += line.firstExpected;
  }
  const missingCount = lines.length - count;
  if (count === 0) return { comparedCount: 0, missingCount, winRatio: null, firstWinRatio: null, changePercent: null };
  return {
    comparedCount: count,
    missingCount,
    winRatio: winRatioText(rounded(expected, BigInt(count))),
    firstWinRatio: winRatioText(rounded(first, BigInt(count))),
    changePercent: changePercentOf(expected, first),
  };
}

/** 공고마다의 지역 id 묶음에서 가장 자주 나온 지역과 나머지 지역 수다. 건수가 같으면 id가 작은 쪽이다. */
export function mainAreaOf(areasByNotice: readonly (readonly bigint[])[]): { readonly areaId: bigint; readonly otherCount: number } | null {
  const counts = new Map<bigint, number>();
  for (const areas of areasByNotice) for (const area of areas) counts.set(area, (counts.get(area) ?? 0) + 1);
  let main: { id: bigint; count: number } | null = null;
  for (const [id, count] of counts) {
    if (main === null || count > main.count || (count === main.count && id < main.id)) main = { id, count };
  }
  return main === null ? null : { areaId: main.id, otherCount: counts.size - 1 };
}

/** 0 이상의 나눗셈을 가까운 정수로 반올림한다. */
function rounded(value: bigint, divisor: bigint): bigint {
  return (value * 2n + divisor) / (divisor * 2n);
}
