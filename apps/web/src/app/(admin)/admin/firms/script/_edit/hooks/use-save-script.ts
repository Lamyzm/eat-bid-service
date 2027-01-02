/**
 * @module 책임: 통화 대본을 저장하고, 고치는 사이에 대본이 바뀌었으면 어느 대본을 남길지 물을 재료를 돌려준다. 저장하는 사이에 누른 이동은 저장한 뒤에
 * 잇는다(#1693).
 */
'use client';

import { useRef, useState } from 'react';

import {
  setOperatorCallScript,
  type OperatorCallScriptRevision,
  type SetOperatorCallScriptCommand
} from '@/api/operator-calls';
import { useStillHere } from '@/app/(admin)/admin/firms/_hooks/use-still-here';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { notifyFailure } from '@/shared/ui/notify';

const TOAST = 'operator-save-call-script';

export function useSaveScript(onSaved: (revision: OperatorCallScriptRevision) => void) {
  const [changed, setChanged] = useState<OperatorCallScriptRevision | null>(null);
  const afterSave = useRef<(() => void) | null>(null);
  const isHere = useStillHere();
  /** 이 화면에서는 저장 줄이나 창에 적는다. 떠난 뒤에는 볼 수 없으니 알림으로 알린다. */
  const tellIfAway = (description: string) => {
    if (!isHere()) notifyFailure('통화 대본을 저장하지 못했어요', { id: TOAST, description });
  };
  const { isPending, isError, mutate } = useSingleMutation({
    mutationFn: (command: SetOperatorCallScriptCommand) => setOperatorCallScript(command),
    onSuccess: (outcome) => {
      if (outcome.kind === 'changed-meanwhile') {
        setChanged(outcome.current);
        tellIfAway(
          '그사이 다른 담당자가 대본을 고쳤어요. 통화 대본 화면으로 돌아가 어느 대본을 남길지 골라 주세요.'
        );
        return;
      }
      onSaved(outcome.current);
      if (isHere()) afterSave.current?.();
    },
    onError: () => tellIfAway('통화 대본 화면으로 돌아가 다시 저장해 주세요.')
  });
  return {
    saving: isPending,
    /** 마지막으로 보낸 저장이 실패했다. */
    failed: isError,
    /** 고치는 사이에 저장된 대본이다. */
    changed,
    keepEditing: () => setChanged(null),
    save: (command: SetOperatorCallScriptCommand) => {
      afterSave.current = null;
      mutate(command);
    },
    /** 저장한 뒤에 할 이동이다. 저장하지 못했거나 그사이 이 화면을 떠났으면 하지 않는다. */
    goAfterSave: (go: () => void) => {
      afterSave.current = go;
    }
  };
}
