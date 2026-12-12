/**
 * @module 책임: 예정가격과 기초금액이 같은 것을 센 금액인지 — 예정가격 대비 투찰률을 기초금액 대비 %로 옮겨도 되는지 — 가리는 판정을 소유한다.
 *
 * eaT는 예정가격을 기초금액 ±3% 안의 복수예비가격에서 뽑는다. 단가 계약 공고(국방부 적격심사 등)는 기초금액은 총액인데 예정가격이 단가로
 * 적혀, 그대로 옮기면 하한·값이 0.0x%가 된다(#905). 이런 공고는 기초금액 대비 %를 만들지 않는다(null) — 추측한 배수로 메우지 않는다(AGENTS 3).
 *
 * 구간은 mart `COMPARABLE_PLANNED_TO_BASE_MIN`·`MAX`(apps/dataplane/src/eatbid/mart/plausibility.py, 0.5~2배, 양끝 포함)와 같아야 한다.
 * 다르면 같은 공고가 분석에서는 값 없음인데 장부·복기에서는 이상한 %로 보인다. 두 런타임의 언어가 달라 상수를 한 파일에서 읽지 못하므로
 * 여기·plausibility.py·Web `base-rate.ts`를 함께 고친다. 구간을 정한 근거(전수 분포)는 plausibility.py에 있다.
 */

/**
 * 예정가격 ÷ 기초금액의 허용 구간(양끝 포함)이다. 소수 첫째까지의 십진 문자열로 두어 SQL 술어(`numeric`)와 아래 정수 판정이 같은 값을
 * 읽는다 — 경계에서 부동소수 반올림이 판정을 뒤집지 않게 한다.
 */
export const COMPARABLE_PLANNED_TO_BASE = { min: "0.5", max: "2.0" } as const;

function scaled(text: string, scale: number): bigint {
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > scale) throw new RangeError(`소수 자리가 ${scale}을 넘는다: ${text}`);
  return BigInt(`${whole}${fraction.padEnd(scale, "0")}`);
}

const MIN_TENTHS = scaled(COMPARABLE_PLANNED_TO_BASE.min, 1);
const MAX_TENTHS = scaled(COMPARABLE_PLANNED_TO_BASE.max, 1);

/**
 * 예정가격과 기초금액(원, 소수 둘째까지의 십진 문자열)이 같은 축의 금액인가. 기초금액이 0 이하면 옮길 수 없으므로 거짓이다.
 */
export function plannedComparableToBase(plannedAmount: string, baseAmount: string): boolean {
  const base = scaled(baseAmount, 2);
  if (base <= 0n) return false;
  const plannedTenths = scaled(plannedAmount, 2) * 10n;
  return plannedTenths >= base * MIN_TENTHS && plannedTenths <= base * MAX_TENTHS;
}
