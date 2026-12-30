/**
 * @module 책임: 이용권 명령 하나(발급·연장·취소·해지)를 보내고, 저장되면 고객 목록 캐시와 서버가 그린 고객 화면을 함께 새로 읽게 한다.
 *
 * 저장하지 못한 이유는 200 결과 안의 거절로 온다(계약 `AccountPassCommandResult`). 거절은 실패 토스트가 아니라 누른 자리가 글로
 * 말하므로 결과를 그대로 돌려준다. 전송 실패만 토스트로 알린다 — 누른 자리가 이미 사라졌을 수 있다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import {
  operatorQueryKeys,
  type AccountPassCommandResult,
  type OperatorAccountPass
} from '@/api/operator';
import { notifyFailure } from '@/shared/ui/notify';

export function usePassCommand<Input>(
  send: (input: Input) => Promise<AccountPassCommandResult>,
  options: {
    /** 저장된 바로 뒤, 목록을 다시 읽기 전에 부른다. 거른 목록에서는 다시 읽으면 누른 줄이 사라져 그 뒤에는 부를 자리가 없다. */
    readonly onSaved?: (accountPass: OperatorAccountPass) => void;
  } = {}
) {
  const client = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: send,
    onSuccess: async (result) => {
      if (result.kind !== 'saved') return;
      options.onSaved?.(result.accountPass);
      await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
      router.refresh();
    },
    onError: () =>
      notifyFailure('저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: 'operator-pass-command' })
  });
}
