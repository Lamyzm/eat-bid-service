/** @module 책임: 이미 보낸 투찰 기록 링크를 끄기 전에 한 번 더 묻고, 끄는 동안과 끄지 못한 것을 그 창에서 보인다(#1737). */
'use client';

import type { useLinkOff } from '../hooks/use-link-off';
import {
  AppDialog,
  AppDialogClose,
  AppDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { LoadingButton } from '@/shared/ui/loading-button';

interface LinkOffConfirmProps {
  readonly open: boolean;
  readonly off: ReturnType<typeof useLinkOff>;
  readonly onOff: () => void;
  readonly onClose: () => void;
}

export function LinkOffConfirm({ open, off, onOff, onClose }: LinkOffConfirmProps) {
  return (
    <AppDialog
      variant='confirm'
      open={open}
      onOpenChange={(next) => {
        if (next || off.isPending) return;
        off.reset();
        onClose();
      }}
    >
      <AppDialogHeader>
        <AppDialogTitle>투찰 기록 링크 끄기</AppDialogTitle>
        <AppDialogDescription>이미 보낸 링크도 열리지 않아요.</AppDialogDescription>
      </AppDialogHeader>
      <AppDialogFooter message={off.isError ? '링크를 끄지 못했어요' : null}>
        <AppDialogClose>취소</AppDialogClose>
        <LoadingButton
          className='bg-danger text-on-brand hover:bg-danger/90'
          loading={off.isPending}
          onClick={onOff}
        >
          끄기
        </LoadingButton>
      </AppDialogFooter>
    </AppDialog>
  );
}
