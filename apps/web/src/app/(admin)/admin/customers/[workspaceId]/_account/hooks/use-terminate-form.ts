/**
 * @module 책임: 계정 끄기 창의 폼 하나를 정의하고 해지 명령에 잇는다 — 값은 TanStack Form이, 보내는 중·거절은 명령이 가지며
 * 보낼 수 있는지는 `terminationCommandOf` 하나가 정한다(ADR 0023, #868).
 */
'use client';

import { terminateAccountPass } from '@/api/operator';
import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { useAppForm } from '@/shared/ui/form';

import { terminationCommandOf, type TerminationValues } from '../utils/present-termination';

const EMPTY: TerminationValues = {
  point: { choice: 'now', on: null },
  reason: null,
  memo: '',
  confirm: ''
};

export function useTerminateForm(input: {
  readonly workspaceId: string;
  /** 저장되면 부른다(창 닫기). 거절과 실패는 창 안에 글로 남는다. */
  readonly onSaved: () => void;
}) {
  const command = usePassCommand(
    (next: NonNullable<ReturnType<typeof terminationCommandOf>>) =>
      terminateAccountPass(input.workspaceId, next),
    { quiet: true }
  );
  const form = useAppForm({
    defaultValues: EMPTY,
    onSubmit: ({ value }) => {
      // 조건이 모자라면 단추가 꺼져 있다. 칸에서 Enter로 낸 제출도 같은 판정으로 막는다.
      const next = terminationCommandOf(value, input.workspaceId);
      if (next === null) return;
      command.mutate(next, {
        onSuccess: (outcome) => {
          if (outcome.kind === 'saved') input.onSaved();
        }
      });
    }
  });
  return { form, command };
}
