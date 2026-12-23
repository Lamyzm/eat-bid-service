/**
 * @module 책임: "기초금액 비슷한 공고"의 범위(기준 기초금액의 0.5배~2배, 양끝 포함)를 셈하는 한 규칙을 소유한다 — 참가제한지역·기관 낙찰 점과
 * 분석 조건이 같은 말에 같은 공고를 세게 한다(#931·#1245).
 */
import { canonicalDecimal, krw, type Money } from "@eatbid/domain";

/**
 * 범위의 배수다. 시안(notice-pre)과 사장님 확인(12-14)이 쓴 범위이고, 예정가격을 기초금액 축으로 옮겨도 되는 구간(`COMPARABLE_PLANNED_TO_BASE`)과
 * 우연히 같은 숫자일 뿐 뜻은 다르다 — 그 상수를 바꿔도 이 범위는 따라가지 않는다. 바꾸면 화면 칸 글(`기초금액 N만~M만 원`)이 응답의 범위를
 * 그대로 그리므로 web은 고치지 않는다.
 */
const BASE_AMOUNT_NEAR = { minHalves: 1n, maxHalves: 4n } as const;

/** 양끝 포함 범위다. */
export interface BaseAmountRange {
  readonly min: Money;
  readonly max: Money;
}

/** 원 단위 소수 둘째까지의 금액에 반의 배수를 곱한다(×0.5·×2). 정수 전(錢)으로 셈해 반올림이 없다 — 0.5배의 끝 전은 올리지 않고 버린다. */
function halves(money: Money, count: bigint): Money {
  const [whole = "0", fraction = ""] = money.amount.split(".");
  const cents = BigInt(`${whole}${fraction.padEnd(2, "0")}`) * count / 2n;
  const text = cents.toString().padStart(3, "0");
  return krw(canonicalDecimal(`${text.slice(0, -2)}.${text.slice(-2)}`, 2));
}

export function baseAmountRange(near: Money): BaseAmountRange {
  return { min: halves(near, BASE_AMOUNT_NEAR.minHalves), max: halves(near, BASE_AMOUNT_NEAR.maxHalves) };
}
