/**
 * @module 책임: 업체 한 곳 운영 판을 서버가 그린 값으로 시작해 캐시에 두고, 전화하지 않을 업체 표시와 전화번호 쓰기가 돌려준 판으로 바로 바꾼다(#712).
 * 통화 목록과 통화 재료에도 같은 번호와 표시가 실리므로 쓰기 뒤에 함께 다시 읽는다(#1689).
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useQuery, useQueryClient } from '@tanstack/react-query';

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
import { useCallRefresh } from '@/app/(admin)/admin/firms/_call-list/hooks/use-call-refresh';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

import type { PhoneToSave } from './use-firm-phone-form';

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
  const refresh = useCallRefresh();
  return useSingleMutation({
    mutationFn: (command: SetOperatorFirmDeclineCommand) =>
      setOperatorFirmDecline(supplierPartyId, command),
    onSuccess: (firm) => {
      write(firm);
      // 표시하면 서버가 다시 연락할 날을 비운다.
      void client.invalidateQueries({ queryKey: operatorQueryKeys.firmNotes(supplierPartyId) });
      void refresh(supplierPartyId);
    }
  });
}

/** 누를 때 화면에 보이던 번호를 적은 시각이다. 그사이 바뀌었으면 서버가 쓰지 않는다. */
interface SeenPhone {
  readonly seenUpdatedAt: string | null;
}

export function useSetPhone(supplierPartyId: string) {
  const write = useFirmWriter(supplierPartyId);
  const refresh = useCallRefresh();
  return useSingleMutation({
    mutationFn: ({ phone, seenUpdatedAt }: SeenPhone & { readonly phone: PhoneToSave }) =>
      setOperatorFirmPhone(supplierPartyId, phone, seenUpdatedAt),
    onSuccess: async ({ response }) => {
      write(response);
      // 출처와 확인한 날은 통화 재료에만 있다. 새 값이 온 뒤에 저장을 끝낸다.
      await refresh(supplierPartyId);
    }
  });
}

export function useClearPhone(supplierPartyId: string) {
  const write = useFirmWriter(supplierPartyId);
  const refresh = useCallRefresh();
  return useSingleMutation({
    mutationFn: ({ seenUpdatedAt }: SeenPhone) =>
      clearOperatorFirmPhone(supplierPartyId, seenUpdatedAt),
    onSuccess: async ({ response }) => {
      write(response);
      await refresh(supplierPartyId);
    }
  });
}
