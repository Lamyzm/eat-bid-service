/** @module 책임: 이용권을 묻는 고객과 어느 쪽이 전화할지 정한다 — 고객이 문의 번호로 걸기, 번호를 남겨 달라고 하기, 남긴 번호로 우리가 걸기. 이용권 칸과 도움말 칸이 함께 쓴다. */
import type { ReadState } from './read-state';

export type InquiryRoute = 'call-us' | 'leave-number' | 'we-call';

/** 번호를 읽지 못했거나 고객이 할 수 없는 일이면 null이다. 전화하라고도, 전화하겠다고도 하지 않는다. */
export function inquiryRoute({
  inquiryPhone,
  contactPhone,
  canWrite
}: {
  /** 운영 설정의 문의 번호다. 비어 있으면 null이다. */
  readonly inquiryPhone: ReadState<string | null>;
  readonly contactPhone: ReadState<string | null>;
  /** 연락받을 번호를 적을 수 있는 사람인가다. */
  readonly canWrite: boolean;
}): InquiryRoute | null {
  if (inquiryPhone.kind !== 'ready') return null;
  if (inquiryPhone.value !== null) return 'call-us';
  if (contactPhone.kind !== 'ready') return null;
  if (contactPhone.value !== null) return 'we-call';
  return canWrite ? 'leave-number' : null;
}
