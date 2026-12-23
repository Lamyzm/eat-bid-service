/**
 * @module 책임: 원화 금액(`Money`, 소수 둘째까지 정확한 십진 글) 여러 개를 부동소수 없이 더한다 — 홈의 낙찰 금액 합이 쓴다.
 *
 * 금액은 소수 둘째를 정수 계수로 옮겨 bigint로 더한다. Number로 더하면 수억 원 합에서 원 단위가 틀린다(AGENTS 15).
 */
import { canonicalDecimal, krw, type Money } from "@eatbid/domain";

const ZERO = krw(canonicalDecimal("0.00", 2));

function coefficientOf(money: Money): bigint {
  const [whole, fraction = ""] = money.amount.split(".");
  return BigInt(`${whole}${fraction.padEnd(2, "0")}`);
}

/** 금액 합이다. 빈 목록은 0원이다. */
export function sumKrw(amounts: readonly Money[]): Money {
  if (amounts.length === 0) return ZERO;
  const total = amounts.reduce((sum, money) => sum + coefficientOf(money), 0n);
  const digits = total.toString().padStart(3, "0");
  return krw(canonicalDecimal(`${digits.slice(0, -2)}.${digits.slice(-2)}`, 2));
}
