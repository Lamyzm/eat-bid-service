/**
 * @module 책임: 고객 한 명 화면의 하늘색 띠가 말하는 계정 상태(이용 중·만료와 그 아래 날짜)와 계정을 끌 때 값이 끊기는 사업장 수,
 * 다음 연장에 이을 입금자, 저장할 수 있는 칸 수를 정한다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  AccountPass,
  OperatorCustomerBusiness,
  OperatorCustomerPassSummary
} from '@/api/operator';
import { dateText, momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
import { expiryText } from '@/app/(admin)/admin/customers/_utils/present-customer';

export interface AccountState {
  readonly running: boolean;
  readonly text: '이용 중' | '만료';
  readonly note: string;
}

/**
 * 지금까지 끊기지 않고 이어진 이용권의 첫 시작이다. 연장할 때마다 줄이 하나씩 이어 붙으므로 마지막 줄의 시작을 보이면 아직 오지 않은 날이
 * `부터`로 읽힌다.
 */
function unbrokenStartOf(passes: readonly AccountPass[]): string | null {
  const counted = passes
    .filter(
      (pass) => pass.canceledAt === null && Temporal.Instant.compare(pass.startsAt, pass.endsAt) < 0
    )
    .toSorted((left, right) => Temporal.Instant.compare(right.startsAt, left.startsAt));
  let start: string | null = null;
  for (const pass of counted) {
    if (start !== null && Temporal.Instant.compare(pass.endsAt, start) < 0) break;
    start = pass.startsAt;
  }
  return start;
}

/** `계정` 칸이다. 운영자가 끈 계정은 만료일 대신 끈 시각을 말한다. */
export function accountStateOf(
  summary: OperatorCustomerPassSummary,
  passes: readonly AccountPass[],
  today: Temporal.PlainDate
): AccountState {
  const { state, endsAt, latestEvent } = summary;
  if (state === 'active' || state === 'ending') {
    const start = unbrokenStartOf(passes);
    return {
      running: true,
      text: '이용 중',
      note: start === null ? '' : `${dateText(kstDateOfText(start), today)}부터`
    };
  }
  const turnedOff =
    endsAt !== null &&
    latestEvent?.kind === 'terminated' &&
    Temporal.Instant.compare(endsAt, latestEvent.occurredAt) <= 0;
  if (turnedOff) {
    return {
      running: false,
      text: '만료',
      note: `${momentText(latestEvent.occurredAt, today)} 끔`
    };
  }
  return {
    running: false,
    text: '만료',
    note: endsAt === null ? '' : `${expiryText(endsAt, today)} 만료`
  };
}

/** 비어 있지 않은 마지막 입금자다. 마지막 기간에 입금자를 적지 않았으면 그 앞에 적은 이름을 쓴다. */
export function lastPayerNameOf(passes: readonly AccountPass[]): string | null {
  const last = passes.findLast((pass) => pass.canceledAt === null && pass.payerName !== null);
  return last?.payerName ?? null;
}

/** 비운 칸과 지금 그대로인 수는 저장하지 않는다. */
export function canSaveSlots(next: number | null, current: number | null): next is number {
  return next !== null && next !== current;
}

/** 지금 값을 받는 사업장 수다. 계정을 끄면 이만큼의 사업장에서 값이 끊긴다. */
export function valueBusinessCount(businesses: readonly OperatorCustomerBusiness[]): number {
  return businesses.filter(({ status }) => status === 'learned' || status === 'formula').length;
}
