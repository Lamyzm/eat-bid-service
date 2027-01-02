/** @module 책임: 투찰 기록 링크를 끄는 명령을 한 번에 하나만 보내고, 끈 뒤의 상태로 링크 자리를 바꾼다(#1737). */
'use client';

import { operatorQueries } from '@/api/operator';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

import { usePutRecordLink } from './use-record-link';

export function useLinkOff(supplierPartyId: string) {
  const putLink = usePutRecordLink(supplierPartyId);
  return useSingleMutation({
    ...operatorQueries.revokeFirmRecordLink(supplierPartyId),
    onSuccess: ({ hasRecord, link }) => putLink({ hasRecord, link })
  });
}
