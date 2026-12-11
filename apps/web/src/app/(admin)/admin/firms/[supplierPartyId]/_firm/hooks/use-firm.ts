/**
 * @module 책임: 업체 한 곳 운영 판을 서버가 그린 값으로 시작해 캐시에 두고, `영업 안 함`·전화번호 쓰기가 돌려준 판으로 바로 바꾼다(#712).
 * `영업 안 함`을 켜면 서버가 다시 연락할 날을 비우므로 같은 업체의 연락 기록 판도 다시 읽는다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  clearOperatorFirmPhone,
  operatorQueries,
  operatorQueryKeys,
  setOperatorFirmDecline,
  setOperatorFirmPhone,
  type OperatorFirmRead,
  type OperatorFirmV1Response,
  type SetOperatorFirmDeclineCommand
} from '@/api/operator';

/** 서버가 막 읽은 판이 처음 값이다. 쓰기 뒤에는 응답 판이 캐시를 덮는다. */
export function useFirm(initial: OperatorFirmV1Response): OperatorFirmV1Response {
  const read = useQuery({
    ...operatorQueries.firm(initial.firm.supplierPartyId),
    initialData: { kind: 'firm', response: initial } satisfies OperatorFirmRead,
    // 서버가 그린 시각을 알려 캐시보다 새 판이면 그 판을 쓴다. 들어올 때마다 다시 읽는 것은 queryOptions의 신선도가 정한다.
    initialDataUpdatedAt: Temporal.Instant.from(initial.asOf).epochMilliseconds
  });
  return read.data.kind === 'firm' ? read.data.response : initial;
}

function useFirmWriter(supplierPartyId: string) {
  const client = useQueryClient();
  return (firm: OperatorFirmV1Response) => {
    const read: OperatorFirmRead = { kind: 'firm', response: firm };
    client.setQueryData(operatorQueryKeys.firm(supplierPartyId), read);
  };
}

export function useSetDecline(supplierPartyId: string) {
  const client = useQueryClient();
  const write = useFirmWriter(supplierPartyId);
  return useMutation({
    mutationFn: (command: SetOperatorFirmDeclineCommand) =>
      setOperatorFirmDecline(supplierPartyId, command),
    onSuccess: (firm) => {
      write(firm);
      void client.invalidateQueries({ queryKey: operatorQueryKeys.firmNotes(supplierPartyId) });
    }
  });
}

export function useSetPhone(supplierPartyId: string) {
  const write = useFirmWriter(supplierPartyId);
  return useMutation({
    mutationFn: (phoneNumber: string) => setOperatorFirmPhone(supplierPartyId, phoneNumber),
    onSuccess: write
  });
}

export function useClearPhone(supplierPartyId: string) {
  const write = useFirmWriter(supplierPartyId);
  return useMutation({
    mutationFn: () => clearOperatorFirmPhone(supplierPartyId),
    onSuccess: write
  });
}
