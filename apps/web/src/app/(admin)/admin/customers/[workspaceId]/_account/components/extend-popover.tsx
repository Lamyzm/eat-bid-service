/**
 * @module 책임: 기간과 사유를 골라 연장하는 펼침을 그린다(admin-area §7). 지난번 기간을 고른 채 펼치고 사유는 비워 둔다. 확인 창은 없다 —
 * 시작 전까지 취소할 수 있다(§7.1).
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useState } from 'react';

import type { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { rejectedTextOf } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { Button } from '@/shared/ui/button';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger
} from '@/shared/ui/popover';

import {
  PassNoteFields,
  PassReasonField,
  PassTermField
} from '@/app/(admin)/admin/customers/[workspaceId]/_components/pass-fields';
import { usePassForm } from '@/app/(admin)/admin/customers/[workspaceId]/_hooks/use-pass-form';
import {
  extendCommandOf,
  type PassBase,
  type PassFormCommand
} from '@/app/(admin)/admin/customers/[workspaceId]/_utils/pass-form';

type ExtendCommand = ReturnType<typeof usePassCommand<PassFormCommand>>;

interface ExtendPopoverProps {
  readonly label: '연장' | '다른 기간';
  readonly lastMonths: number | null;
  readonly base: PassBase;
  readonly command: ExtendCommand;
  readonly today: Temporal.PlainDate;
  readonly className?: string;
}

export function ExtendPopover({ label, className, ...form }: ExtendPopoverProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // 보내는 동안은 닫지 않는다. 닫으면 거절한 까닭을 말할 자리가 없고, 명령을 비우면 곁의 단추가 풀려 한 번 더 연장할 수 있다.
        if (form.command.isPending) return;
        form.command.reset();
        setOpen(next);
      }}
    >
      <PopoverTrigger
        appearance='plain'
        render={<Button variant='outline' size='sm' className={className} />}
      >
        {label}
      </PopoverTrigger>
      <PopoverContent align='end' className='w-87.5 rounded-panel p-5'>
        <PopoverTitle className='mb-3 text-subhead font-bold'>연장</PopoverTitle>
        <ExtendForm {...form} onSaved={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function ExtendForm({
  lastMonths,
  base,
  command,
  today,
  onSaved
}: Omit<ExtendPopoverProps, 'label' | 'className'> & { readonly onSaved: () => void }) {
  const form = usePassForm({
    lastMonths,
    slots: null,
    onSubmit: (values) => {
      const next = extendCommandOf(values);
      if (next === null) return;
      command.mutate(next, {
        onSuccess: (outcome) => {
          if (outcome.kind === 'saved') onSaved();
        }
      });
    }
  });
  const failure = command.isError ? '연장하지 못했어요' : rejectedTextOf(command.data, today);
  return (
    <form.AppForm>
      <form.FormFrame blocked={command.isPending} aria-label='연장' className='grid gap-3'>
        <PassTermField form={form} base={base} today={today} expiryLabel='새 만료일' />
        <PassReasonField form={form} />
        <PassNoteFields form={form} />
        {/* 실패 글이 들어와도 아래 단추가 밀리지 않게 한 줄을 늘 비워 둔다. */}
        <p role='alert' className='min-h-6 text-label font-semibold text-danger'>
          {failure}
        </p>
        <div className='grid grid-cols-2 gap-2'>
          <PopoverClose render={<Button variant='outline' size='sm' />}>취소</PopoverClose>
          <form.Subscribe selector={(state) => state.values}>
            {(values) => (
              <form.SubmitButton
                size='sm'
                loading={command.isPending}
                disabled={extendCommandOf(values) === null}
              >
                {command.isError ? '다시 시도' : '연장'}
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
