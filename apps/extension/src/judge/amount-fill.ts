/**
 * @module 책임: 우리 값을 eaT 입찰금액 칸에 넣어도 되는지(ADR 0077 조건 2·5), 패널이 보일 %를 eaT 표시와 어떻게 맞추는지, 칸에
 * 적힌 금액이 우리 값과 같은지(조건 4)를 정하는 순수 규칙을 소유한다.
 */
import { eatBidRate, truncatedRate } from './eat-amount';
import type { EatPageReading } from './eat-page';
import type { FillOutcome } from './eat-page-messages';
import { formatWon } from './value-format';

/** 패널이 받은 우리 값이다. 금액은 쉼표 없는 원 단위 숫자 글자, %는 기초금액 대비 %(소수 넷째 자리까지)다. */
export interface OurValue {
  readonly bidNo: string;
  readonly amount: string;
  readonly rate: string;
}

/** Server 금액은 원 단위 올림이라 소수가 늘 0이다. 0이 아닌 소수가 남으면 eaT 칸에 넣을 수 없는 값이라 null이다. */
export function serverWonDigits(amountText: string): string | null {
  const match = /^([0-9]+)(?:\.(0*))?$/u.exec(amountText.trim());
  return match?.[1] === undefined ? null : match[1].replace(/^0+(?=[0-9])/u, '');
}

/**
 * 우리 금액이 eaT 기초가격에서 나온 값인지다. Server는 `금액 = 올림(기초금액 × % / 100)`으로 낸다. 같은 식에 eaT 기초가격을 넣어
 * 같은 금액이 나오면 두 기초금액이 같은 값(부가세 포함 여부까지)이다. 다르면 우리 %가 eaT가 보일 %와 어긋나므로 넣지 않는다.
 */
export function baseAgrees(amount: string, base: string, rate: string): boolean {
  const match = /^([0-9]+)(?:\.([0-9]+))?$/u.exec(rate.trim());
  if (match?.[1] === undefined || !/^[0-9]+$/u.test(amount) || !/^[0-9]+$/u.test(base)) return false;
  const fraction = match[2] ?? '';
  const scaledRate = BigInt(`${match[1]}${fraction}`);
  const divisor = 10n ** BigInt(fraction.length + 2);
  const product = BigInt(base) * scaledRate;
  const ceiling = product / divisor + (product % divisor === 0n ? 0n : 1n);
  return ceiling === BigInt(amount);
}

/**
 * 패널이 크게 보일 %다. eaT 기초가격을 알면 eaT가 칸 옆에 보일 바로 그 값(우리 금액 ÷ 기초가격, 셋째 자리 버림)을 보이고, 모르면 우리
 * %를 셋째 자리에서 버린다. 우리 %가 89.2175여도 eaT는 89.217로 보이므로 패널도 89.217이다.
 */
export function displayRate(ours: OurValue, reading: EatPageReading | null): string {
  const base = reading?.bidNo === ours.bidNo ? reading.amount?.baseAmount ?? null : null;
  return (base === null ? null : eatBidRate(ours.amount, base)) ?? truncatedRate(ours.rate) ?? ours.rate;
}

/**
 * 금액 넣기 단추를 켤지다. 모두 맞아야 켠다: 내공고현황에서 연 입찰 화면이고, 열린 공고번호가 값의 공고번호와 같고(조건 5), eaT가
 * 넣을 수 있다고 판정했고(마감 공고에도 칸은 켜져 있다), 총액계약의 칸을 찾았고 쓸 수 있고(조건 2), 기초가격이 우리 것과 같다.
 * 하나라도 모르면 끈다 — 복사는 남는다.
 */
export function fillReady(reading: EatPageReading | null, ours: OurValue): boolean {
  if (reading === null || reading.screen !== 'bid' || reading.bidNo !== ours.bidNo) return false;
  if (reading.ability?.able !== true) return false;
  const field = reading.amount?.field ?? null;
  const base = reading.amount?.baseAmount ?? null;
  if (field === null || field.contract !== 'total' || !field.editable || base === null) return false;
  return baseAgrees(ours.amount, base, ours.rate);
}

/**
 * 넣은 뒤 칸에서 다시 읽은 결과다. `fieldAmount`는 eaT가 투찰 때 쓸 칸 값이다. 칸 옆 eaT 표시 글자는 합성 키를 eaT가 무시하면 비므로 보이지 않는다.
 */
export interface FieldComparison {
  readonly state: 'filled' | 'differs';
  readonly fieldAmount: string | null;
  /** 칸 금액이 우리 금액보다 얼마나 높거나 낮은지다(`26,428원`). 금액이 같거나 칸을 못 읽었으면 null이다. */
  readonly gap: { readonly side: 'above' | 'below'; readonly won: string } | null;
}

/** 칸과 우리 값을 대조한 결과다. 들어갔으면 칸과 대조한 것이고, `failed`는 넣지 못한 것이라 칸의 금액을 우리가 넣은 것처럼 보이지 않는다. */
export type FillResult = FieldComparison | { readonly state: 'failed' };

/** 사용자가 마지막으로 누른 넣기 하나다. 어느 공고에 얼마를 부탁했고 어떤 답을 받았는지만 적는다. */
export interface FillAttempt {
  readonly bidNo: string;
  readonly amount: string;
  readonly outcome: FillOutcome;
}

/**
 * 칸 값(eaT가 쓰는 것), 화면 글자(사용자가 보는 것), 칸 옆 투찰률(사장님이 맞추는 것)이 모두 우리 값과 같아야 들어간 것이다. 하나라도
 * 다르면 다르다고 보인다(조건 4) — 글자만 바뀌고 칸 값이 그대로면 eaT는 옛 금액으로 투찰한다.
 */
export function fillResult(reading: EatPageReading | null, ours: OurValue): FieldComparison {
  const field = reading?.bidNo === ours.bidNo ? reading.amount?.field ?? null : null;
  const base = reading?.amount?.baseAmount ?? null;
  const expectedRate = base === null ? null : eatBidRate(ours.amount, base);
  const same = field !== null
    && field.value === ours.amount
    && field.text === ours.amount
    && expectedRate !== null
    && field.bidRate === expectedRate;
  const fieldAmount = field?.value ?? null;
  return { state: same ? 'filled' : 'differs', fieldAmount, gap: fieldAmount === null ? null : wonGap(fieldAmount, ours.amount) };
}

function wonGap(field: string, ours: string): FieldComparison['gap'] {
  if (!/^[0-9]+$/u.test(field) || field === ours) return null;
  const distance = BigInt(field) - BigInt(ours);
  return { side: distance > 0n ? 'above' : 'below', won: `${formatWon(String(distance < 0n ? -distance : distance))}원` };
}

/**
 * 답을 모르는 넣기는 칸 값이 부탁한 금액이면 들어간 것이라 끝낸 넣기로 굳힌다 — 답만 잃었거나 늦게 들어간 경우다. 굳히지 않으면 뒤에
 * 사장님이 칸을 고쳤을 때 들어갔던 넣기가 못 넣은 것으로 뒤집힌다.
 */
export function settledAttempt(reading: EatPageReading | null, attempt: FillAttempt | undefined): FillAttempt | undefined {
  if (attempt?.outcome !== 'unknown') return attempt;
  const entered = reading?.bidNo === attempt.bidNo && reading.amount?.field?.value === attempt.amount;
  return entered ? { ...attempt, outcome: 'done' } : attempt;
}

/** 사용자가 쓸 수 있는 칸에 금액이 적혀 있는지다. 빈 칸(eaT 초깃값 0)은 아직 정하지 않은 것이라 추천과 견주지 않는다. */
function hasAmount(reading: EatPageReading | null, ours: OurValue): boolean {
  const field = reading?.bidNo === ours.bidNo ? reading.amount?.field ?? null : null;
  return field !== null && field.contract === 'total' && field.editable && /[1-9]/u.test(field.value ?? '');
}

/**
 * eaT 금액 칸과 추천을 견준 결과다. 넣기를 누르지 않았어도 칸에 금액이 있으면 견준다(PDR-0047 결정 1) — 복사해 붙이거나 직접 친 금액도 추천과 같은지
 * 알아야 한다. 견줄 것이 없으면 null이다.
 *
 * 누른 넣기가 거절됐거나 들어간 것을 보지 못했으면 못 넣은 것이다. 그 뒤에 손으로 같은 금액을 넣었으면 같다고 한다. 못 넣은 결과는 같은 금액에만
 * 붙인다 — 같은 공고라도 사업장이 바뀌면 금액이 달라져, 앞 사업장의 실패를 새 값에 붙이지 않는다.
 */
export function fieldAgainst(reading: EatPageReading | null, ours: OurValue, attempt: FillAttempt | undefined): FillResult | null {
  const comparison = hasAmount(reading, ours) ? fillResult(reading, ours) : null;
  if (attempt === undefined || attempt.bidNo !== ours.bidNo) return comparison;
  if (settledAttempt(reading, attempt)?.outcome === 'done') return fillResult(reading, ours);
  return comparison?.state !== 'filled' && attempt.amount === ours.amount ? { state: 'failed' } : comparison;
}
