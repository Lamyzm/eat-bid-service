/**
 * @module 책임: 이용권을 받거나 늘리는 길을 정한다 — 안내 한 줄, 번호를 남기는 칸, 입금 계좌. 문의 번호가 없으면 전화하라고 하지 않고, 입금 계좌는 이용 중에만
 * 보인다(PDR-0017 결정 5·9).
 */
import type { MyReadinessPass } from '@/api/account';

import type { InquiryRoute } from '@/app/(workspace)/account/_utils/inquiry-route';

export interface PassInquiry {
  readonly guide: string | null;
  /** 이용권이 없으면 연락받을 번호를 이 칸에서 바로 남긴다. */
  readonly asksPhone: boolean;
  readonly showsBank: boolean;
}

const GUIDE: Readonly<Record<InquiryRoute, string>> = {
  'call-us': '이용권은 전화로 문의해 주세요',
  'leave-number': '번호를 남겨 주시면 전화드릴게요',
  'we-call': '남겨 주신 번호로 전화드릴게요'
};

export function passInquiry(
  passState: MyReadinessPass['state'],
  route: InquiryRoute | null
): PassInquiry {
  if (passState === 'active')
    return { guide: '입금이 확인되면 연장돼요', asksPhone: false, showsBank: true };
  return { guide: route === null ? null : GUIDE[route], asksPhone: true, showsBank: false };
}
