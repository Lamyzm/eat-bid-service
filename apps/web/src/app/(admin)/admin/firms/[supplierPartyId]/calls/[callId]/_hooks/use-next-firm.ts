/** @module 책임: 전화할 곳을 읽어 이 통화 다음에 전화할 업체를 돌려준다. 읽지 못하면 다음 업체 없이 목록으로만 가게 한다(#1693). */
'use client';

import { useCallList } from '@/app/(admin)/admin/firms/_call-list/hooks/use-call-list';
import { presentCallList } from '@/app/(admin)/admin/firms/_call-list/utils/present-call-list';

import { nextFirmAfter, type NextFirm } from '../_utils/next-firm';

export function useNextFirm(supplierPartyId: string): NextFirm {
  const list = useCallList();
  switch (list.kind) {
    case 'ready':
      return nextFirmAfter(presentCallList(list.response), supplierPartyId, list.response.today);
    case 'reading':
      return { kind: 'reading' };
    case 'failed':
    case 'forbidden':
      return { kind: 'none' };
  }
}
