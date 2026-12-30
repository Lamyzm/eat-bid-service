/** @module 책임: 운영 설정의 문의 번호와 고객이 남긴 번호를 읽어 이용권을 어떻게 물을지 정한 값을 준다. */
'use client';

import { inquiryRoute, type InquiryRoute } from '../_utils/inquiry-route';
import { mapRead } from '../_utils/read-state';
import { useOperatorContact } from './use-account-reads';
import { useAccountScope } from './use-account-scope';
import { useContactPhone } from './use-contact-phone';

export function useInquiryRoute(): InquiryRoute | null {
  const { canWrite } = useAccountScope();
  const inquiryPhone = mapRead(useOperatorContact(), ({ contact }) => contact.phoneNumber);
  const contactPhone = mapRead(useContactPhone(), ({ phoneNumber }) => phoneNumber);
  return inquiryRoute({ inquiryPhone, contactPhone, canWrite });
}
