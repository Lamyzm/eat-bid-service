/** @module 책임: 통화 대본을 고치는 칸을 조립한다. 저장, 그만두기, 그사이 바뀐 대본을 고르는 일을 폼과 잇는다(#1693). */
'use client';

import { useRef, useState } from 'react';

import type { OperatorCallScriptRevision } from '@/api/operator-calls';
import { DiscardDialog } from '@/app/(admin)/admin/firms/_components/discard-dialog';
import { SavingLock } from '@/app/(admin)/admin/firms/_components/saving-lock';
import { blankToken } from '@/app/(admin)/admin/firms/_script/utils/fill-script';
import { Button } from '@/shared/ui/button';
import { useHoldLeaving } from '@/shell/layout/leave-guard';

import { useSaveScript } from '../hooks/use-save-script';
import { useScriptForm } from '../hooks/use-script-form';
import { ChangedDialog } from './changed-dialog';
import { RepliesField } from './replies-field';
import { SaveFailed } from './save-failed';
import { StepsField } from './steps-field';

interface ScriptEditorProps {
  /** 고치기 시작한 대본이다. 처음 쓰면 null이다. */
  readonly basis: OperatorCallScriptRevision | null;
  readonly onSaved: (revision: OperatorCallScriptRevision) => void;
  readonly onCancel: () => void;
  /** 고치던 것을 버리고, 그사이 저장된 대본에서 다시 시작한다. */
  readonly onLoadChanged: (revision: OperatorCallScriptRevision) => void;
}

/** 고치기 시작하면 누른 단추가 사라진다. 고치는 칸의 첫 제목에서 이어 읽게 한다. */
const focusOnOpen = (heading: HTMLElement | null) => heading?.focus({ preventScroll: true });

export function ScriptEditor({ basis, onSaved, onCancel, onLoadChanged }: ScriptEditorProps) {
  /** 저장하는 사이에 누른 이동이다. 저장한 뒤에 이어서 하고, 저장하지 못하면 하지 않는다. */
  const afterSave = useRef<(() => void) | null>(null);
  const { saving, failed, changed, keepEditing, save } = useSaveScript((revision) => {
    onSaved(revision);
    afterSave.current?.();
  });
  const send: typeof save = (command) => {
    afterSave.current = null;
    save(command);
  };
  const form = useScriptForm({
    script: basis?.script ?? null,
    onSubmit: (script) => send({ basedOnChangeId: basis?.changeId ?? null, script })
  });
  /** 저장하지 않고 떠날지 묻는 중이다. `go`는 떠나기로 하면 이어서 할 이동이다. */
  const [leaving, setLeaving] = useState<{ readonly go: () => void } | null>(null);
  const leave = (go: () => void) => {
    if (form.state.isDefaultValue) return false;
    if (saving) afterSave.current = go;
    else setLeaving({ go });
    return true;
  };
  useHoldLeaving(leave);
  return (
    <form.AppForm>
      <form.FormFrame
        blocked={saving}
        aria-label='통화 대본 고치기'
        // 초점을 옮긴 칸이 위 머리나 아래 저장 줄에 가리지 않게 한다.
        className='grid gap-3 [&_input]:scroll-my-28 [&_textarea]:scroll-my-28'
      >
        <p className='text-control break-keep text-ink-2'>
          {blankToken('업체 이름')}처럼 적힌 자리는 통화할 때 그 업체의 정보로 바뀌어 나와요.
        </p>
        <SavingLock saving={saving} className='grid items-start gap-3 lg:grid-cols-2'>
          <StepsField form={form} headingRef={focusOnOpen} />
          <RepliesField form={form} />
        </SavingLock>
        <div className='sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-2 rounded-panel bg-panel p-3 shadow-float'>
          {failed ? <SaveFailed className='me-auto ps-1.5' /> : null}
          <Button
            variant='ghost'
            className='h-11'
            disabled={saving}
            onClick={() => {
              if (!leave(() => {})) onCancel();
            }}
          >
            그만두기
          </Button>
          <form.SubmitButton loading={saving} className='h-11'>
            저장
          </form.SubmitButton>
        </div>
      </form.FormFrame>
      <DiscardDialog
        title='고친 대본을 저장하지 않았어요'
        description='그만두면 고친 내용이 사라져요.'
        stayLabel='계속 고치기'
        leaveLabel='저장하지 않고 그만두기'
        open={leaving !== null}
        onStay={() => setLeaving(null)}
        onLeave={() => {
          onCancel();
          leaving?.go();
        }}
      />
      <ChangedDialog
        changed={changed}
        saving={saving}
        failed={failed}
        onKeepEditing={keepEditing}
        onLoad={onLoadChanged}
        onSaveMine={({ changeId }) =>
          send({ basedOnChangeId: changeId, script: form.state.values })
        }
      />
    </form.AppForm>
  );
}
