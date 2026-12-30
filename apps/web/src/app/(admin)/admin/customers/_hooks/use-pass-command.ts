/**
 * @module 책임: 이용권 명령 하나(계정 켜기·연장·취소·계정 끄기)를 보내고, 저장되면 고객 목록 캐시와 서버가 그린 고객 화면을 새로 읽게 한다.
 *
 * 저장하지 못한 이유는 200 결과 안의 거절로 온다(계약 `AccountPassCommandResult`). 거절은 실패 토스트가 아니라 누른 자리가 글로
 * 말하므로 결과를 그대로 돌려준다. 전송 실패는 창이나 폼이 있으면 그 안에서 말하고(`quiet`), 단추 하나뿐인 자리만 토스트로 알린다.
 */
'use client';

import type { AccountPassCommandResult, OperatorAccountPass } from '@/api/operator';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { notifyFailure } from '@/shared/ui/notify';

import { useCustomerRefresh } from './use-customer-refresh';

export function usePassCommand<Input>(
  send: (input: Input) => Promise<AccountPassCommandResult>,
  options: {
    /** 저장된 바로 뒤, 목록을 다시 읽기 전에 부른다. 거른 목록에서는 다시 읽으면 누른 줄이 사라져 그 뒤에는 부를 자리가 없다. */
    readonly onSaved?: (accountPass: OperatorAccountPass) => void;
    /** 누른 자리가 실패를 글로 말하면 켠다. 토스트를 띄우지 않는다. */
    readonly quiet?: boolean;
  } = {}
) {
  const { refresh, reread, refreshing } = useCustomerRefresh();
  const command = useSingleMutation({
    mutationFn: send,
    onSuccess: async (result) => {
      if (result.kind !== 'saved') return;
      options.onSaved?.(result.accountPass);
      await refresh();
    },
    onError: () => {
      // 답만 잃고 저장됐을 수 있다. 목록을 다시 읽어 새 만료일을 보여, 다시 누른 단추가 한 번 더 연장하지 않게 한다.
      void reread();
      if (options.quiet === true) return;
      notifyFailure('저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', {
        id: 'operator-pass-command'
      });
    }
  });
  return { ...command, isPending: command.isPending || refreshing };
}
