/**
 * @module 책임: 운영 고객 화면이 같은 말로 쓰는 고객 이름·이용권 상태·만료일·사유·거절 이유·사업장 상태의 화면 글을 소유한다.
 *
 * 말의 정본은 admin-area §3·§6.4와 state-words §3.2다. 목록과 고객 한 명이 같은 함수를 써야 같은 상태가 같은 말로 보인다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  AccountPassGrantReason,
  AccountPassRejection,
  AccountPassTerminationReason,
  OperatorBusinessStatus,
  OperatorCustomerName,
  OperatorCustomerPassState
} from '@/api/operator';
import type { Tone } from '@/shared/ui/tone-tag';
import { expiresOnOf, kstDateOf } from './pass-dates';

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** 올해가 아니면 연도를 붙인다(admin-area §3 이용권 기간). */
export function dateText(date: Temporal.PlainDate, today: Temporal.PlainDate): string {
  const day = `${twoDigits(date.month)}-${twoDigits(date.day)}`;
  return date.year === today.year ? day : `${date.year}-${day}`;
}

export function expiryText(endsAt: string, today: Temporal.PlainDate): string {
  return dateText(expiresOnOf(endsAt), today);
}

/** 변경 이력의 `12-09 19:51`이다. */
export function momentText(instant: string, today: Temporal.PlainDate): string {
  const zoned = Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');
  return `${dateText(zoned.toPlainDate(), today)} ${twoDigits(zoned.hour)}:${twoDigits(zoned.minute)}`;
}

export function joinedDateText(createdAt: string, today: Temporal.PlainDate): string {
  return dateText(kstDateOf(Temporal.Instant.from(createdAt)), today);
}

/** 운영자 이름 → 상호 `외 N` → `이름 없음 · 가입 날짜`(admin-area §3.1). */
export function customerNameText(
  name: OperatorCustomerName,
  createdAt: string,
  today: Temporal.PlainDate
): string {
  switch (name.kind) {
    case 'operator':
      return name.text;
    case 'business':
      return name.otherBusinessCount > 0
        ? `${name.label} 외 ${name.otherBusinessCount}`
        : name.label;
    case 'unnamed':
      return `이름 없음 · ${joinedDateText(createdAt, today)} 가입`;
  }
}

export function passStateLabel(
  state: OperatorCustomerPassState,
  isNew: boolean
): { readonly text: string; readonly tone: Tone } {
  if (isNew) return { text: '새 고객', tone: 'caution' };
  switch (state) {
    case 'none':
      return { text: '이용권 없음', tone: 'neutral' };
    case 'active':
      return { text: '이용 중', tone: 'brand' };
    case 'ending':
      return { text: '만료 7일 전', tone: 'caution' };
    case 'expired':
      return { text: '이용권 만료', tone: 'neutral' };
  }
}

export const GRANT_REASON_TEXT: Readonly<Record<AccountPassGrantReason, string>> = {
  payment: '입금',
  pilot: '시범',
  free: '무료',
  correction: '정정'
};

export const TERMINATION_REASON_TEXT: Readonly<Record<AccountPassTerminationReason, string>> = {
  refund: '환불',
  correction: '정정',
  other: '기타'
};

/** 로그인 메일은 목록에서만 가린다. 고객 한 명 화면은 남의 번호로 가입한 것을 가리려고 그대로 보인다(admin-area §6.1). */
export function maskedEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  return `${email.slice(0, 1)}***${email.slice(at)}`;
}

/** `1248100998` → `124-81-00998`. 형식이 다르면 그대로 둔다. */
export function businessNumberText(number: string): string {
  const digits = number.replaceAll('-', '');
  return /^\d{10}$/u.test(digits)
    ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`
    : number;
}

/** 사업장 줄의 지금 상태다(admin-area §6.4). 같은 번호인 고객 번호는 줄이 따로 붙인다. */
export function businessStatusLabel(status: OperatorBusinessStatus): {
  readonly text: string;
  readonly tone: Tone;
} {
  switch (status) {
    case 'same-number':
      return { text: '같은 번호', tone: 'caution' };
    case 'conflict':
      return { text: 'eaT 업체가 둘', tone: 'danger' };
    case 'unobserved':
      return { text: '투찰 기록에서 아직 못 찾음', tone: 'caution' };
    case 'no-pass':
      return { text: '입금 확인 전', tone: 'neutral' };
    case 'expired':
      return { text: '이용권 만료', tone: 'neutral' };
    case 'learned':
      return { text: '학습 값', tone: 'brand' };
    case 'formula':
      return { text: '계산식 값', tone: 'neutral' };
  }
}

function seatItemText(item: { kind: 'atom'; atom: string } | { kind: 'no-main-item-restriction' }): string {
  return item.kind === 'atom' ? item.atom : '품목 제한 없음';
}

/** 저장하지 못한 이유를 운영자 말로 옮긴다. 결과 union은 계약 그대로 두고 글만 바꾼다. */
export function rejectionText(rejection: AccountPassRejection, today: Temporal.PlainDate): string {
  switch (rejection.reason) {
    case 'pass-active':
      return `이미 이용 중이에요 · 만료일 ${expiryText(rejection.endsAt, today)}`;
    case 'expiry-before-start':
      return '만료일이 시작일보다 앞이에요';
    case 'pass-ended':
      return '그사이 만료됐어요';
    case 'not-latest':
      return '가장 나중 줄만 취소할 수 있어요';
    case 'cancel-deadline-passed':
      return '취소 기한이 지났어요';
    case 'not-cancelable':
      return '취소할 수 없는 줄이에요';
    case 'no-active-pass':
      return '이용 중인 이용권이 없어요';
    case 'confirmation-mismatch':
      return '고객 번호가 달라요';
    case 'termination-in-past':
      return '해지일은 오늘 이후여야 해요';
    case 'termination-after-pass-end':
      return `해지일이 만료일 ${expiryText(rejection.endsAt, today)} 뒤예요`;
    case 'memo-required':
      return '기타 사유는 메모를 적어 주세요';
    case 'seat-taken': {
      // 칸을 앞에 두고 주인을 붙인다(seat-map §4.2). 칸 수는 주인이 여럿인 칸을 한 번만 센다.
      const [first] = rejection.conflicts;
      const cells = new Set(rejection.conflicts.map((conflict) => `${conflict.seat.regionCodeValueId}:${seatItemText(conflict.seat.item)}`));
      const cell = first === undefined ? '' : `${first.regionLabel ?? '지역'} · ${seatItemText(first.seat.item)}`;
      const holder = first?.holder.name ?? '이름 없음';
      return cells.size <= 1 ? `${cell} · ${holder} 자리예요` : `${cell} 외 ${cells.size - 1}칸 · 다른 고객 자리예요`;
    }
    case 'seat-already-held':
      return '이미 이 고객 자리예요';
    case 'seat-ended':
      return '이미 끝난 자리예요';
    case 'region-not-eligibility-area':
      return '참가제한지역이 아니에요';
    case 'item-not-observed':
      return '아직 공고에 없는 품목이에요';
  }
}
