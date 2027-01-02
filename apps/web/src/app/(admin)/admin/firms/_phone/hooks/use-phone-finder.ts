/** @module 책임: 전화할 곳에서 번호가 없는 업체의 번호 칸과, 그 업체가 바로 나오는 주소를 만들 업체 정보를 함께 읽는다(#1685). */
'use client';

import type { OperatorCallFirm, OperatorCallListV1Response } from '@/api/operator-calls';

import { phoneLinksOf } from '../utils/phone-links';
import { presentPhones, type PhoneCell } from '../utils/present-phones';
import { useFirmAbout } from './use-firm-about';
import { useFirmPhones } from './use-firm-phones';

export type PhoneFinderState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retrying: boolean; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly cells: readonly PhoneCell[] };

export function usePhoneFinder(
  firm: OperatorCallFirm,
  areas: OperatorCallListV1Response['areas']
): PhoneFinderState {
  const phones = useFirmPhones(firm.supplierPartyId);
  const { about, ...read } = useFirmAbout(firm.supplierPartyId);
  if (phones.kind === 'ready' && about !== null) {
    return {
      kind: 'ready',
      cells: presentPhones(phones.entries, phoneLinksOf(about, firm, areas))
    };
  }
  if (phones.kind !== 'failed' && !read.failed) return { kind: 'reading' };
  return {
    kind: 'failed',
    retrying: read.retrying || (phones.kind === 'failed' && phones.retrying),
    retry: () => {
      if (phones.kind === 'failed') phones.retry();
      if (read.failed) read.retry();
    }
  };
}
