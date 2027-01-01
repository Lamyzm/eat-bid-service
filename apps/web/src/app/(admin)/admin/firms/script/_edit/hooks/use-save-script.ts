/** @module 책임: 통화 대본을 저장하고, 고치는 사이에 대본이 바뀌었으면 어느 대본을 남길지 물을 재료를 돌려준다(#1693). */
'use client';

import { useState } from 'react';

import {
  setOperatorCallScript,
  type OperatorCallScriptRevision,
  type SetOperatorCallScriptCommand
} from '@/api/operator-calls';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

export function useSaveScript(onSaved: (revision: OperatorCallScriptRevision) => void) {
  const [changed, setChanged] = useState<OperatorCallScriptRevision | null>(null);
  const { isPending, isError, mutate } = useSingleMutation({
    mutationFn: (command: SetOperatorCallScriptCommand) => setOperatorCallScript(command),
    onSuccess: (outcome) => {
      if (outcome.kind === 'changed-meanwhile') {
        setChanged(outcome.current);
        return;
      }
      onSaved(outcome.current);
    }
  });
  return {
    saving: isPending,
    /** 마지막으로 보낸 저장이 실패했다. */
    failed: isError,
    /** 고치는 사이에 저장된 대본이다. */
    changed,
    keepEditing: () => setChanged(null),
    save: mutate
  };
}
