/** @module 책임: 칸의 번호를 지우기 전에 어느 번호인지 보이고 한 번 더 묻는 창을 그린다. 번호는 이력이 없어 지우면 다시 찾아 적어야 한다(#1689·#1685). */
'use client';

import { useEffect } from 'react';

import { dropHeldEnter, useClickGuard } from '@/shared/lib/use-click-guard';
import {
  AppDialog,
  AppDialogClose,
  AppDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';

interface PhoneClearConfirmProps {
  readonly open: boolean;
  /** 번호를 얻은 곳이다. */
  readonly name: string;
  readonly phoneNumber: string;
  /** 전화에 쓰는 번호다. 지우면 다른 번호를 골라야 전화한다. */
  readonly chosen: boolean;
  readonly onClear: () => void;
  readonly onClose: () => void;
}

export function PhoneClearConfirm({
  open,
  name,
  phoneNumber,
  chosen,
  onClear,
  onClose
}: PhoneClearConfirmProps) {
  const guard = useClickGuard();
  useEffect(() => {
    if (open) guard.start();
  }, [open, guard]);
  return (
    <AppDialog
      variant='confirm'
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      {/* 창을 연 두 번 누르기의 둘째 누름이 `지우기`에 떨어지지 않게 한다. */}
      <div className='contents' onClickCapture={guard.swallow} onKeyDownCapture={dropHeldEnter}>
        <AppDialogHeader>
          <AppDialogTitle>번호 지우기</AppDialogTitle>
          <AppDialogDescription>
            <span className='block tabular-nums'>
              {name} {phoneNumber}
            </span>
            {chosen ? (
              <span className='mt-3 block text-ink-1'>
                전화 걸 번호예요. 지우면 다른 번호를 골라야 전화할 수 있어요.
              </span>
            ) : null}
          </AppDialogDescription>
        </AppDialogHeader>
        <AppDialogFooter>
          <AppDialogClose>취소</AppDialogClose>
          <Button className='bg-danger text-on-brand hover:bg-danger/90' onClick={onClear}>
            지우기
          </Button>
        </AppDialogFooter>
      </div>
    </AppDialog>
  );
}
