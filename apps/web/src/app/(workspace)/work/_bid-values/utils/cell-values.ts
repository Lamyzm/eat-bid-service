/**
 * @module 책임: 사업장 값 칸이 없는 넣을 공고 응답(운영자 둘러보기)의 이번 달 맞춤·전국 규칙 칸을 사업장 순번마다의 값 글로 옮기는
 * 일을 소유한다. 사업장 값 칸(#533)을 실은 응답은 이 규칙을 쓰지 않는다(`server-values.ts`).
 *
 * N번 값은 등록 순서 N번째 사업장의 값이다(PDR-0011 결정 2). 값을 다시 계산하지 않고 기초금액 대비 % 소수 셋째 자리로 옮기기만
 * 한다(ADR 0074).
 */
import type { BidBoardRowWire } from '@eatbid/contracts/api/v1/me';

import { bidFigure } from '@/entities/bid-figure/bid-figure';
import { NOT_OFFERED, NOT_YET, type ValueText } from './server-values';

type MarketCell = NonNullable<BidBoardRowWire['market']>;
type RuleCell = NonNullable<BidBoardRowWire['rule']>;
type RuleReason = Extract<RuleCell, { state: 'not-applicable' }>['reasons'][number];
type Position = {
  readonly order: number;
  readonly amount: { readonly amount: string };
  readonly baseRelativeRate: { readonly value: string };
};

/**
 * 값 없음 까닭은 상태 사전의 고객 말로만 말한다(docs/product/state-words.md §3). 기다리면 오는 값은 `계산 전`, 이 공고에 내지 않는
 * 값은 `드리지 않아요`다 — 기다려도 안 오는 값을 계산 전이라 하면 거짓이다. 세부 원인 코드는 운영 화면에만 둔다.
 */
const RULE_REASONS: Record<RuleReason, string> = {
  'participation-unobserved': NOT_YET,
  'participation-below-rule': NOT_OFFERED,
  'floor-rate-unobserved': NOT_YET,
  'floor-rate-outside-rule': NOT_OFFERED
};

function positionValue(position: Position | undefined): string | null {
  return position === undefined ? null : bidFigure(position, null).baseRelative;
}

/** 맞춤 칸에서 순위 하나의 값이다. 사업장이 하나면 그 사업장 혼자 넣을 때의 값(`single`)을 쓴다. */
function marketValue(cell: MarketCell, order: number, businessCount: number): string | null {
  if (cell.state !== 'applicable') return null;
  const pool: readonly Position[] = [...cell.positions, ...cell.spares];
  return positionValue(
    businessCount === 1 ? cell.single : pool.find((entry) => entry.order === order)
  );
}

/** 공고 한 건에서 사업장 하나의 규칙 값 칸이다. 서버 규칙이 낸 순위 값을 그대로 옮긴다. */
export function ruleText(row: BidBoardRowWire, order: number): ValueText {
  const cell = row.rule;
  if (cell === null) return { value: null, reason: NOT_YET };
  if (cell.state !== 'applicable') return { value: null, reason: RULE_REASONS[cell.reasons[0]!] };
  const value = positionValue(cell.positions.find((entry) => entry.order === order));
  // 규칙은 섰지만 이 순번 자리가 없다. 기다려도 오지 않는 값이라 계산 전이 아니다.
  return { value, reason: value === null ? NOT_OFFERED : null };
}

/**
 * 이달 값 판이다. 맞춤 값이 없는 사업장이 하나라도 있으면 판을 비운다 — 그 달은 공고마다 값을 싣는다(`value90Text`). 판에 까닭만
 * 두면 기다려도 오지 않는 값을 "계산 전"이라 말하게 된다(#497).
 */
export function marketMonthTexts(
  rows90: readonly BidBoardRowWire[],
  businessCount: number
): ValueText[] {
  const cell =
    rows90
      .map((row) => row.market)
      .find((entry) => entry !== null && entry.state === 'applicable') ?? null;
  const texts = Array.from({ length: businessCount }, (_, index) => ({
    value: cell === null ? null : marketValue(cell, index + 1, businessCount),
    reason: null
  }));
  return texts.every((entry) => entry.value !== null) ? texts : [];
}

/**
 * 판이 빈 달의 90% 공고 한 건에서 사업장 하나의 값 칸이다. 그 공고의 맞춤 값을 먼저 쓰고, 없으면 전국 규칙 값을 쓴다. 둘 다 없으면
 * 규칙의 까닭을 말한다 — 맞춤의 까닭(기록 문턱 미달)은 기다려도 풀리지 않아 이 칸의 할 말이 아니다.
 */
export function value90Text(row: BidBoardRowWire, order: number, businessCount: number): ValueText {
  const market = row.market === null ? null : marketValue(row.market, order, businessCount);
  return market === null ? ruleText(row, order) : { value: market, reason: null };
}
