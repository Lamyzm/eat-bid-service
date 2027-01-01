/** @module 책임: 업체 한 곳의 통화 재료를 서버가 그린 값으로 시작해 캐시에 두고, 담기·번호 저장·연락 기록 뒤의 새 값을 화면에 돌려준다(#1689). */
'use client';

import { Temporal } from '@eatbid/domain';
import { useQuery } from '@tanstack/react-query';

import {
  operatorCallQueries,
  type OperatorCallSheetRead,
  type OperatorCallSheetV1Response
} from '@/api/operator-calls';

export function useCallSheet(initial: OperatorCallSheetV1Response): OperatorCallSheetV1Response {
  const read = useQuery({
    ...operatorCallQueries.sheet(initial.firm.supplierPartyId),
    initialData: { kind: 'sheet', response: initial } satisfies OperatorCallSheetRead,
    initialDataUpdatedAt: Temporal.Instant.from(initial.asOf).epochMilliseconds
  });
  return read.data.kind === 'sheet' ? read.data.response : initial;
}
