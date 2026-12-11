/**
 * @module 책임: 운영자만 보는 원인 코드(state-words §3.2)의 운영자 글·할 일과, 같은 사실이 고객에게 어느 상태로 보이는지의 짝을 소유한다.
 *
 * 같은 사실을 고객에게는 할 일로, 운영자에게는 막힌 곳으로 말한다. 원인 코드의 이름이 고객 상태 코드와 같아도(`firm.unobserved`)
 * 사전이 다르다 — 고객 글과 운영자 글은 바뀌는 까닭이 다르다.
 */
import type { Temporal } from "@eatbid/domain";
import type { CustomerStateCode } from "./customer-states.js";
import type { StateDetail } from "./entry.js";
import { fullDayText, timeText } from "./format.js";

/** `value.pending`의 갈래. 기초금액이 없거나 시장의 공고가 모자란다. */
export type ValuePendingCause = "base-amount-missing" | "market-short";

/** `value.formula`의 세 갈래. build 기록의 계산한 업체 집합과 학습 기억이 모자라 건너뛴 업체 집합에서 가른다(ADR 0089 결정 6). */
export type FormulaValueCause = "not-learned-firm" | "learned-from-next-build" | "few-bids";

export interface OperatorReasonFacts {
  "pass.waiting": undefined;
  "pass.ended": { readonly expiresOn: Temporal.PlainDate };
  "pass.ending": { readonly expiresOn: Temporal.PlainDate };
  "firm.unobserved": undefined;
  "firm.ambiguous": undefined;
  "area.unset": undefined;
  /** 운영 화면의 고객 번호다(`고객 12`). */
  "owner.undecided": { readonly customerNumber: bigint };
  "owner.other": { readonly customerNumber: bigint };
  "auction.floor-88": undefined;
  "auction.not-collected": undefined;
  "value.pending": { readonly cause: ValuePendingCause };
  "value.learned": { readonly computedAt: Temporal.ZonedDateTime; readonly today: Temporal.PlainDate };
  "value.formula": { readonly cause: FormulaValueCause };
  "check.failed": { readonly referenceId?: string };
}

export type OperatorReasonCode = keyof OperatorReasonFacts;

/**
 * 고객에게 보이는 모습. 값이 보이는 원인은 상태가 아니라 값이다. 값 종류(학습 값·계산식 값)는 고객 화면에 내보내지 않는다 — 방법
 * 이름을 고르게 하지 않는다(ui-words 원칙 3, 2026-12-09 Q7).
 */
export type CustomerView =
  | { readonly kind: "state"; readonly states: readonly CustomerStateCode[] }
  | { readonly kind: "value"; readonly chip?: CustomerStateCode };

export interface OperatorReasonEntry<Code extends OperatorReasonCode = OperatorReasonCode> {
  readonly code: Code;
  readonly audience: "operator";
  /** 운영 화면의 사업장 줄·`값 확인`에 보이는 글. */
  readonly label: string;
  readonly detail?: StateDetail<OperatorReasonFacts[Code]>;
  readonly customer: CustomerView;
  /** 운영자 할 일. 운영 화면의 단추 글이다. */
  readonly operatorActions: readonly string[];
}

type Dictionary = { readonly [Code in OperatorReasonCode]: OperatorReasonEntry<Code> };

const state = (...states: CustomerStateCode[]): CustomerView => Object.freeze({ kind: "state", states: Object.freeze(states) });
const VALUE: CustomerView = Object.freeze({ kind: "value" });
const expiry = ({ expiresOn }: { readonly expiresOn: Temporal.PlainDate }) => [`만료일 ${fullDayText(expiresOn)}`];
const customer = ({ customerNumber }: { readonly customerNumber: bigint }) => [`고객 ${customerNumber}`];

const PENDING_CAUSE: Readonly<Record<ValuePendingCause, string>> = Object.freeze({
  "base-amount-missing": "기초금액 없음",
  "market-short": "시장 공고 부족",
});

const FORMULA_CAUSE: Readonly<Record<FormulaValueCause, string>> = Object.freeze({
  "not-learned-firm": "학습 업체가 아님",
  "learned-from-next-build": "다음 계산부터 학습 값",
  "few-bids": "투찰 기록 적음",
});

function entry<Code extends OperatorReasonCode>(code: Code, rest: Omit<OperatorReasonEntry<Code>, "code" | "audience">): OperatorReasonEntry<Code> {
  return Object.freeze({ code, audience: "operator", ...rest });
}

export const OPERATOR_REASONS: Dictionary = Object.freeze({
  "pass.waiting": entry("pass.waiting", { label: "이용권 없음", customer: state("value.pass-waiting"), operatorActions: ["이용권 발급"] }),
  "pass.ended": entry("pass.ended", { label: "이용권 만료", detail: expiry, customer: state("value.pass-ended"), operatorActions: ["연장", "이용권 발급"] }),
  "pass.ending": entry("pass.ending", { label: "만료 7일 전", detail: expiry, customer: Object.freeze({ kind: "value", chip: "value.pass-ending" }), operatorActions: ["연장"] }),
  // 명단에 한 번도 없는 번호다.
  "firm.unobserved": entry("firm.unobserved", { label: "투찰 기록에서 아직 못 찾음", customer: state("firm.unobserved"), operatorActions: ["번호 확인"] }),
  // 지난 12달 투찰도 운영자가 정한 지역도 없다. 처음 들어오는 업체도 받으므로(#502 결정 4) 운영자가 지역을 정해야 넣을 공고가 열린다.
  "area.unset": entry("area.unset", { label: "지역 정하지 않음", customer: state("business.checking", "business.checking-some"), operatorActions: ["지역 정하기"] }),
  "firm.ambiguous": entry("firm.ambiguous", { label: "eaT 업체가 둘", customer: state("business.checking"), operatorActions: ["업체 확정"] }),
  // 같은 번호가 두 고객에 있고 연결 계정을 정하기 전이다. 새로 등록한 쪽 줄에 뜬다(ADR 0089 결정 3).
  "owner.undecided": entry("owner.undecided", { label: "같은 사업자번호", detail: customer, customer: state("business.checking"), operatorActions: ["연결 계정 정하기"] }),
  "owner.other": entry("owner.other", { label: "연결 계정", detail: customer, customer: state("business.other-owner"), operatorActions: ["연결 바꾸기"] }),
  "auction.floor-88": entry("auction.floor-88", { label: "하한율 88% 공고", customer: state("value.not-offered"), operatorActions: [] }),
  "auction.not-collected": entry("auction.not-collected", { label: "공고 수집 전 · 마감 지남", customer: state("value.not-yet"), operatorActions: [] }),
  "value.pending": entry("value.pending", { label: "값 없음", detail: ({ cause }) => [PENDING_CAUSE[cause]], customer: state("value.not-yet"), operatorActions: [] }),
  "value.learned": entry("value.learned", { label: "학습 값", detail: ({ computedAt, today }) => [`계산 시각 ${timeText(computedAt, today)}`], customer: VALUE, operatorActions: [] }),
  "value.formula": entry("value.formula", { label: "계산식 값", detail: ({ cause }) => [FORMULA_CAUSE[cause]], customer: VALUE, operatorActions: ["학습 업체로 정하기"] }),
  "check.failed": entry("check.failed", { label: "판정 실패", detail: ({ referenceId }) => (referenceId ? [`참조 번호 ${referenceId}`] : []), customer: state("page.failed", "block.read-failed"), operatorActions: ["서버 기록 확인"] }),
});
