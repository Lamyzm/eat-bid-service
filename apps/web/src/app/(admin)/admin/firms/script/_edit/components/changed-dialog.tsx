/** @module 책임: 고치는 사이에 다른 담당자가 대본을 저장했을 때, 그 대본을 불러올지 내 대본으로 덮을지 고르게 한다(#1693). */
'use client';

import { useRef } from 'react';

import type { OperatorCallScriptRevision } from '@/api/operator-calls';
import { dateText, kstDayOf, timeText } from '@/shared/lib/kst-text';
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { SaveFailed } from './save-failed';

interface ChangedDialogProps {
  /** 고치는 사이에 저장된 대본이다. null이면 창을 열지 않는다. */
  readonly changed: OperatorCallScriptRevision | null;
  readonly saving: boolean;
  /** 이 창에서 보낸 저장이 실패했다. */
  readonly failed: boolean;
  /** 아무것도 하지 않고 고치던 칸으로 돌아간다. */
  readonly onKeepEditing: () => void;
  readonly onLoad: (revision: OperatorCallScriptRevision) => void;
  readonly onSaveMine: (revision: OperatorCallScriptRevision) => void;
}

export function ChangedDialog({
  changed,
  saving,
  failed,
  onKeepEditing,
  onLoad,
  onSaveMine
}: ChangedDialogProps) {
  const keep = useRef<HTMLButtonElement>(null);
  return (
    <AppDialog
      variant='confirm'
      open={changed !== null}
      onOpenChange={(next) => {
        if (!next && !saving) onKeepEditing();
      }}
      // 어느 쪽을 골라도 한 사람이 고친 것이 사라진다. 이어 누른 Enter가 고르지 않게 계속 고치는 쪽에서 시작한다.
      initialFocus={() => keep.current}
    >
      {changed === null ? null : (
        <>
          <AppDialogHeader>
            <AppDialogTitle>고치는 사이에 대본이 바뀌었어요</AppDialogTitle>
          </AppDialogHeader>
          <AppDialogBody>
            <p className='text-control break-keep text-ink-2'>
              {dateText(kstDayOf(changed.changedAt))} {timeText(changed.changedAt)}에 다른 담당자가
              대본을 고쳐 저장했어요. 바뀐 대본을 불러오면 내가 고친 내용이 사라지고, 내 대본으로
              저장하면 다른 담당자가 고친 내용이 사라져요.
            </p>
            <div className='mt-4 grid gap-2'>
              <Button variant='outline' disabled={saving} onClick={() => onLoad(changed)}>
                바뀐 대본 불러오기
              </Button>
              <LoadingButton variant='outline' loading={saving} onClick={() => onSaveMine(changed)}>
                내 대본으로 덮어쓰기
              </LoadingButton>
              {failed ? <SaveFailed /> : null}
            </div>
          </AppDialogBody>
          <AppDialogFooter>
            <Button ref={keep} disabled={saving} onClick={onKeepEditing}>
              계속 고치기
            </Button>
          </AppDialogFooter>
        </>
      )}
    </AppDialog>
  );
}
