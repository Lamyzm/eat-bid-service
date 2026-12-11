/**
 * @module 책임: `새 고객에서 빼기` 명령 하나를 보내고, 빼면 고객 갈래 캐시(목록 칩·고객 변경 기록)를 함께 새로 읽게 한다(admin-area §5, #689).
 *
 * 그 사이 이용권을 받아 새 고객이 아니면 결과 `not-new`로 온다. 누른 자리가 글로 말하도록 결과를 그대로 돌려주고, 전송 실패만 토스트로 알린다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { dismissOperatorNewCustomer, operatorQueryKeys } from '@/api/operator';
import { notifyFailure } from '@/shared/ui/notify';

export function useDismissNewCustomer(
  workspaceId: string,
  options: {
    readonly onDismissed?: (dismissedAt: string) => void;
  } = {}
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => dismissOperatorNewCustomer(workspaceId),
    onSuccess: async (result) => {
      const state = result.kind === 'dismissed' ? result.response.newCustomer : null;
      if (state?.state === 'dismissed') options.onDismissed?.(state.dismissedAt);
      await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
    },
    onError: () =>
      notifyFailure('새 고객에서 빼지 못했어요. 잠시 후 다시 눌러 주세요.', {
        id: 'operator-dismiss-new-customer'
      })
  });
}
