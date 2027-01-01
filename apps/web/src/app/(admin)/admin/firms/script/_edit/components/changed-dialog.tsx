/** @module 책임: 고치는 사이에 다른 대본이 저장됐을 때, 그 대본을 불러올지 내 대본으로 저장할지 고르게 한다(#1693). */
'use client';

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

interface ChangedDialogProps {
  /** 고치는 사이에 저장된 대본이다. null이면 창을 열지 않는다. */
  readonly changed: OperatorCallScriptRevision | null;
  readonly saving: boolean;
  /** 아무것도 하지 않고 고치던 칸으로 돌아간다. */
  readonly onKeepEditing: () => void;
  readonly onLoad: (revision: OperatorCallScriptRevision) => void;
  readonly onSaveMine: (revision: OperatorCallScriptRevision) => void;
}

export function ChangedDialog({
  changed,
  saving,
  onKeepEditing,
  onLoad,
  onSaveMine
}: ChangedDialogProps) {
  return (
    <AppDialog
      variant='confirm'
      open={changed !== null}
      onOpenChange={(next) => {
        if (!next && !saving) onKeepEditing();
      }}
    >
      {changed === null ? null : (
        <>
          <AppDialogHeader>
            <AppDialogTitle>고치는 사이에 대본이 바뀌었어요</AppDialogTitle>
          </AppDialogHeader>
          <AppDialogBody>
            <p className='text-control break-keep text-ink-2'>
              {dateText(kstDayOf(changed.changedAt))} {timeText(changed.changedAt)}에 다른 대본이
              저장됐어요. 바뀐 대본을 불러오면 지금 고친 내용은 사라져요.
            </p>
          </AppDialogBody>
          <AppDialogFooter>
            <Button variant='outline' disabled={saving} onClick={() => onLoad(changed)}>
              바뀐 대본 불러오기
            </Button>
            <LoadingButton loading={saving} onClick={() => onSaveMine(changed)}>
              내가 고친 대본으로 저장
            </LoadingButton>
          </AppDialogFooter>
        </>
      )}
    </AppDialog>
  );
}
