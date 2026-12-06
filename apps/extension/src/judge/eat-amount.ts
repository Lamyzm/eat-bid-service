/**
 * @module 책임: eaT 입찰 화면의 금액 쪽 사실(기초가격, 입찰금액 칸의 값·글자·투찰률 표시, 총액/단가 계약)을 페이지 상태에서 읽는 모양과
 * 규칙, 그리고 eaT가 투찰률을 보이는 식(소수 셋째 자리 버림)을 소유한다. 무엇을 넣고 맞았는지 판정하는 것은 amount-fill이 한다.
 */
import type { EatPageState } from './eat-page-state';

/** 입찰금액 칸이다. 값은 쉼표를 걷은 원 단위 숫자 글자이고 비었으면 null이다. */
export interface EatAmountField {
  /** 단가계약이면 넣을 칸이 단가 칸이다(ADR 0077 조건 2). 이 조각은 총액 칸만 채운다. */
  readonly contract: 'total' | 'unit-price';
  readonly editable: boolean;
  /** Nexacro 칸 값이다. eaT는 투찰할 때 화면 글자가 아니라 이 값을 쓴다(실측 화면 코드). */
  readonly value: string | null;
  /** 화면에 보이는 글자다. */
  readonly text: string | null;
  /** 칸 옆 투찰률 표시의 숫자다(끝의 0을 걷은 꼴, 예 "89.217"). 비었으면 null이다. */
  readonly bidRate: string | null;
}

/** 공고 상세의 금액 쪽이다. 기초가격은 쉼표를 걷은 원 단위 숫자 글자다. 금액 칸은 입찰 화면에만 있다. */
export interface EatAmountReading {
  readonly baseAmount: string | null;
  readonly field: EatAmountField | null;
}

const DIGITS = /^[0-9]+$/u;

/** 쉼표·공백을 걷어 원 단위 정수 글자로 맞춘다. 소수·음수·다른 글자가 섞이면 못 읽은 것이다. 앞의 0은 걷는다. */
export function wonDigits(text: string | null): string | null {
  const cleaned = text?.replaceAll(',', '').trim() ?? '';
  if (!DIGITS.test(cleaned)) return null;
  return cleaned.replace(/^0+(?=[0-9])/u, '');
}

/** 끝의 0과 점을 걷는다. eaT는 자바스크립트 숫자를 그대로 글자로 써서 89.210이 89.21로 보인다. */
export function trimRate(text: string): string {
  return text.includes('.') ? text.replace(/0+$/u, '').replace(/\.$/u, '') : text;
}

/** 투찰률 표시 글자("(기초가격 대비 투찰률 : 89.217%)")에서 숫자만 꺼낸다. */
export function bidRateOf(text: string | null): string | null {
  const match = /([0-9]+(?:\.[0-9]+)?)\s*%/u.exec(text ?? '');
  return match?.[1] === undefined ? null : trimRate(match[1]);
}

/**
 * eaT가 보일 투찰률이다: `floor(금액 / 기초가격 × 100 × 1000) / 1000`(실측 화면 코드). 부동소수 대신 정수로 셈해 같은 버림을 낸다 —
 * 패널의 %가 eaT 칸 옆 %와 한 자리라도 다르면 사장님이 무엇을 믿을지 모르게 된다.
 */
export function eatBidRate(amount: string, base: string): string | null {
  if (!DIGITS.test(amount) || !DIGITS.test(base) || BigInt(base) === 0n) return null;
  const milli = (BigInt(amount) * 100_000n) / BigInt(base);
  const whole = milli / 1000n;
  const fraction = String(milli % 1000n).padStart(3, '0');
  return trimRate(`${whole}.${fraction}`);
}

/** 기초금액 대비 %(소수 넷째 자리까지 올 수 있다)를 eaT처럼 셋째 자리에서 버려 보인다. */
export function truncatedRate(rateText: string): string | null {
  const match = /^([0-9]+)(?:\.([0-9]*))?$/u.exec(rateText.trim());
  if (match === null) return null;
  return trimRate(`${match[1]}.${(match[2] ?? '').padEnd(3, '0').slice(0, 3)}`);
}

/** 페이지 상태에서 금액 쪽을 읽는다. 상세 화면이 아니면 부르지 않는다. 금액 칸은 입찰 화면에서만 읽는다. */
export function amountFromState(state: EatPageState, bidScreen: boolean): EatAmountReading {
  const fieldState = state.amountField?.trim();
  const field: EatAmountField | null = bidScreen && (fieldState === 'editable' || fieldState === 'locked')
    ? {
        contract: state.unitPriceShown?.trim() === 'N' ? 'total' : 'unit-price',
        editable: fieldState === 'editable',
        value: wonDigits(state.amountValue),
        text: wonDigits(state.amountText),
        bidRate: bidRateOf(state.bidRateText),
      }
    : null;
  return { baseAmount: wonDigits(state.baseAmount), field };
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

/** 다른 실행 맥락에서 건너온 금액 쪽을 확인한다. 꼴이 어긋나면 undefined다. */
export function parseEatAmount(value: unknown): EatAmountReading | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'object' || value === undefined) return undefined;
  const amount = value as { baseAmount?: unknown; field?: unknown };
  if (!nullableString(amount.baseAmount)) return undefined;
  if (amount.field === null) return { baseAmount: amount.baseAmount, field: null };
  if (typeof amount.field !== 'object' || amount.field === undefined) return undefined;
  const field = amount.field as Record<string, unknown>;
  if (field.contract !== 'total' && field.contract !== 'unit-price') return undefined;
  if (typeof field.editable !== 'boolean') return undefined;
  if (!nullableString(field.value) || !nullableString(field.text) || !nullableString(field.bidRate)) return undefined;
  return {
    baseAmount: amount.baseAmount,
    field: { contract: field.contract, editable: field.editable, value: field.value, text: field.text, bidRate: field.bidRate },
  };
}

export function sameAmount(left: EatAmountReading | null, right: EatAmountReading | null): boolean {
  if (left === null || right === null) return left === right;
  if (left.baseAmount !== right.baseAmount) return false;
  const [a, b] = [left.field, right.field];
  if (a === null || b === null) return a === b;
  return a.contract === b.contract && a.editable === b.editable && a.value === b.value && a.text === b.text && a.bidRate === b.bidRate;
}
