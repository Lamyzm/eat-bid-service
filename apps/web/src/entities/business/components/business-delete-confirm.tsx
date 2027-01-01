/** @module 책임: 사업장을 삭제하기 전에 어느 사업장인지와 삭제하면 달라지는 것을 말하고 한 번 더 묻는 창을 그린다. 내 계정과 운영자 고객 화면이 같은 말로 묻는다(#1683). */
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
import { LoadingButton } from '@/shared/ui/loading-button';

interface BusinessDeleteConfirmProps {
  /** 닫히는 동안에도 `name`과 `number`는 그대로 준다. 글이 창보다 먼저 사라지지 않게 한다. */
  readonly open: boolean;
  readonly name: string;
  /** `900-00-10023` */
  readonly number: string;
  readonly pending: boolean;
  readonly failed: boolean;
  readonly onDelete: () => void;
  /** 삭제하는 중에는 부르지 않는다. */
  readonly onClose: () => void;
}

export function BusinessDeleteConfirm({
  open,
  name,
  number,
  pending,
  failed,
  onDelete,
  onClose
}: BusinessDeleteConfirmProps) {
  const guard = useClickGuard();
  useEffect(() => {
    if (open) guard.start();
  }, [open, guard]);
  return (
    <AppDialog
      variant='confirm'
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      {/* 창을 연 두 번 누르기의 둘째 누름과 누르고 있는 Enter가 창의 단추를 누르지 않게 한다. */}
      <div className='contents' onClickCapture={guard.swallow} onKeyDownCapture={dropHeldEnter}>
        <AppDialogHeader>
          <AppDialogTitle className='leading-snug wrap-anywhere'>{name} 삭제</AppDialogTitle>
          <AppDialogDescription>
            <span className='block tabular-nums'>{number}</span>
            <span className='mt-3 block text-ink-1'>
              삭제하면 이 사업장의 값과 성적이 나오지 않아요. 다시 등록할 수 있어요.
            </span>
          </AppDialogDescription>
        </AppDialogHeader>
        <AppDialogFooter
          message={
            failed ? (
              <p role='alert' className='text-label leading-5 font-semibold text-danger'>
                삭제하지 못했어요. 다시 시도해 주세요.
              </p>
            ) : null
          }
        >
          <AppDialogClose>취소</AppDialogClose>
          <LoadingButton
            className='bg-danger text-on-brand hover:bg-danger/90'
            loading={pending}
            loadingLabel='삭제하는 중…'
            onClick={() => {
              // 닫히는 동안에도 단추는 잠깐 남아 있다.
              if (open) onDelete();
            }}
          >
            삭제
          </LoadingButton>
        </AppDialogFooter>
      </div>
    </AppDialog>
  );
}
