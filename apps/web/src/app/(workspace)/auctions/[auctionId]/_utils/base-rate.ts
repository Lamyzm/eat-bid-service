/**
 * @module 책임: 명단 투찰률(예정가격 대비 %)을 장부와 같은 식으로 기초금액 대비 %와 원 금액으로 옮기고, 소수 십진 문자열을 정수 단위로
 * 견주는 규칙을 공고 상세 안에서 한 곳에 둔다.
 *
 * 장부(#307)는 `투찰률 × 예정가격 ÷ 기초금액`을 소수 넷째에서 반올림하고 원 금액은 그 %에서 `올림(기초금액 × % / 100)` 한 식으로만 만든다.
 * 명단 줄을 다른 식(관측 금액, 내림, 부동소수)으로 옮기면 같은 공고의 내 값이 위 칸과 명단 줄에서 갈린다. 그래서 서버 식을 정수 산술
 * 그대로 옮긴다(AGENTS 15).
 */
import { groupDigits } from '@/shared/lib/number-format';

/** 소수점을 떼어 정수 계수로 만든다. 자리가 scale보다 길면 던진다 — 조용히 자르면 비교가 틀린다. */
export function scaled(text: string, scale: number): bigint {
  const negative = text.startsWith('-');
  const [whole = '0', fraction = ''] = (negative ? text.slice(1) : text).split('.');
  if (fraction.length > scale) throw new RangeError(`소수 자리가 ${scale}을 넘는다: ${text}`);
  const value = BigInt(`${whole}${fraction.padEnd(scale, '0')}`);
  return negative ? -value : value;
}

function decimalText(coefficient: bigint, scale: number): string {
  const digits = coefficient.toString().padStart(scale + 1, '0');
  return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

/**
 * 예정가격 ÷ 기초금액이 0.5~2배(양끝 포함) 안인가. 서버 `plannedComparableToBase`(procurement/domain/planned-base-comparable.ts)와
 * mart `COMPARABLE_PLANNED_TO_BASE_MIN`·`MAX`와 같은 구간이어야 한다 — 다르면 장부 줄이 없는 공고만 위 칸과 명단 줄에서 0.0x%로 갈린다.
 * 단가 계약 공고는 예정가격이 단가로 적혀 이 구간 밖이다(#905).
 */
function plannedComparableToBase(planned: bigint, base: bigint): boolean {
  const tenths = planned * BigInt(10);
  return tenths >= base * BigInt(5) && tenths <= base * BigInt(20);
}

/**
 * 투찰률(소수 셋째)을 기초금액 대비 %(소수 넷째, 반올림)로 옮긴다. 장부 `baseRelativeOf`와 같은 식이다. 기초금액이 0이거나 예정가격이
 * 기초금액과 같은 축의 금액이 아니면 옮기지 않는다(null) — 다른 배수로 메우지 않는다.
 */
export function baseRelativeOf(
  rate: string,
  plannedAmount: string,
  baseAmount: string
): string | null {
  const base = scaled(baseAmount, 2);
  if (base <= BigInt(0)) return null;
  if (!plannedComparableToBase(scaled(plannedAmount, 2), base)) return null;
  const numerator = scaled(rate, 3) * scaled(plannedAmount, 2) * BigInt(10);
  const coefficient = (numerator * BigInt(2) + base) / (base * BigInt(2));
  return decimalText(coefficient, 4);
}

/** 원 금액 = 올림(기초금액 × % / 100)이다. 장부 `ledgerAmount`와 같은 식이고 "27,124,318원" 꼴로 낸다. */
export function ledgerWonText(baseAmount: string, rate: string): string {
  const numerator = scaled(baseAmount, 2) * scaled(rate, 4);
  const denominator = BigInt(10) ** BigInt(8);
  const won = (numerator + denominator - BigInt(1)) / denominator;
  return `${groupDigits(won)}원`;
}

/** 계약 금액 문자열("27124318.00")을 "27,124,318원"으로 낸다. 원 아래 자리가 있으면 자르지 않는다. */
export function moneyText(amount: string): string {
  const [whole = '0', fraction = ''] = amount.split('.');
  const rest = fraction.replace(/0+$/, '');
  return `${groupDigits(whole)}${rest === '' ? '' : `.${rest}`}원`;
}

/** 두 기초금액 대비 %의 차이(소수 넷째 → 셋째 반올림)를 "0.122" 꼴로 낸다. `high`가 더 커야 한다. */
export function gapText(high: string, low: string): string {
  const difference = scaled(high, 4) - scaled(low, 4);
  const rounded = (difference + BigInt(5)) / BigInt(10);
  const digits = rounded.toString().padStart(4, '0');
  return `${digits.slice(0, -3)}.${digits.slice(-3)}`;
}
