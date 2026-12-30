/**
 * @module 책임: 계정의 사업장 칸 수를 저장하는 명령 하나를 보내고, 저장되면 고객 화면과 목록을 새로 읽게 한다(PDR-0044). 실패는 부르는 자리가
 * 말한다 — `칸 늘리기`는 알림으로, 칸 수 창은 창 안의 글로.
 */
'use client';

import { setOperatorBusinessSlots } from '@/api/operator';
import { useCustomerRefresh } from '@/app/(admin)/admin/customers/_hooks/use-customer-refresh';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

export function useSetSlots(workspaceId: string) {
  const { refresh, refreshing } = useCustomerRefresh();
  const command = useSingleMutation({
    mutationFn: (slots: number) => setOperatorBusinessSlots(workspaceId, slots),
    onSuccess: refresh
  });
  return { ...command, isPending: command.isPending || refreshing };
}

export type SetSlotsCommand = ReturnType<typeof useSetSlots>;
