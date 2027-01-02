/** @module 책임: 적던 것을 저장하지 않고 떠나려 할 때, 이어서 적을지 버릴지 묻는 창을 그린다. 통화 결과와 통화 대본이 함께 쓴다(#1693). */
'use client';

import { useRef } from 'react';

import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';

interface DiscardDialogProps {
  /** 저장하지 않은 것을 말하는 제목이다. */
  readonly title: string;
  /** 떠나면 어떻게 되는지다. */
  readonly description: string;
  readonly stayLabel: string;
  readonly leaveLabel: string;
  readonly open: boolean;
  readonly onStay: () => void;
  readonly onLeave: () => void;
}

export function DiscardDialog({
  title,
  description,
  stayLabel,
  leaveLabel,
  open,
  onStay,
  onLeave
}: DiscardDialogProps) {
  const stay = useRef<HTMLButtonElement>(null);
  return (
    <AppDialog
      variant='confirm'
      open={open}
      onOpenChange={(next) => {
        if (!next) onStay();
      }}
      // 이어 누른 Enter가 적던 것을 지우지 않게, 남는 쪽에서 시작한다.
      initialFocus={() => stay.current}
    >
      <AppDialogHeader>
        <AppDialogTitle>{title}</AppDialogTitle>
      </AppDialogHeader>
      <AppDialogBody>
        <p className='text-control text-ink-2'>{description}</p>
      </AppDialogBody>
      <AppDialogFooter>
        <Button ref={stay} variant='outline' onClick={onStay}>
          {stayLabel}
        </Button>
        <Button onClick={onLeave}>{leaveLabel}</Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
