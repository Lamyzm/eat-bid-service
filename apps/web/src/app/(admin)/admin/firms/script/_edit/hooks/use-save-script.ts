/** @module 책임: 통화 대본을 저장하고, 고치는 사이에 대본이 바뀌었으면 어느 대본을 남길지 물을 재료를 돌려준다(#1693). */
'use client';

import { useState } from 'react';

import {
  setOperatorCallScript,
  type OperatorCallScriptRevision,
  type SetOperatorCallScriptCommand
} from '@/api/operator-calls';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { closeNotice, notifyFailure } from '@/shared/ui/notify';

const TOAST = 'operator-call-script';

export function useSaveScript(onSaved: (revision: OperatorCallScriptRevision) => void) {
  const [changed, setChanged] = useState<OperatorCallScriptRevision | null>(null);
  const { isPending, mutate } = useSingleMutation({
    mutationFn: (command: SetOperatorCallScriptCommand) => setOperatorCallScript(command),
    onSuccess: (outcome) => {
      if (outcome.kind === 'changed-meanwhile') {
        setChanged(outcome.current);
        return;
      }
      closeNotice(TOAST);
      onSaved(outcome.current);
    },
    onError: () =>
      notifyFailure('통화 대본을 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: TOAST })
  });
  return {
    saving: isPending,
    /** 고치는 사이에 저장된 대본이다. */
    changed,
    keepEditing: () => setChanged(null),
    save: mutate
  };
}
