/**
 * @module 책임: 이 고객에서 사업장 하나를 빼는 명령을 보내고, 빼면 고객 갈래 캐시와 화면을 새로 읽으며 사라질 줄 대신 표 제목으로 초점을 보낸다(#473).
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { operatorQueryKeys, revokeOperatorCustomerBusiness } from '@/api/operator';
import { notifyFailure } from '@/shared/ui/notify';

export function useRevokeBusiness(input: {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  /** 빼기에 성공하면 그 줄이 사라진다. 초점이 body로 떨어지지 않게 보낼 표 제목(`tabIndex=-1`)의 id다. */
  readonly headingId: string;
}) {
  const client = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => revokeOperatorCustomerBusiness(input.workspaceId, input.registeredBusinessId),
    // 확인 단계를 그대로 둔 채 줄이 사라지기를 기다린다 — 처음 단추로 돌아가면 그 사이 다시 누를 수 있다.
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
      document.getElementById(input.headingId)?.focus();
      router.refresh();
    },
    onError: () =>
      notifyFailure('사업장을 빼지 못했어요. 화면을 새로 고친 뒤 다시 눌러 주세요.', {
        id: 'operator-revoke-business'
      })
  });
}
