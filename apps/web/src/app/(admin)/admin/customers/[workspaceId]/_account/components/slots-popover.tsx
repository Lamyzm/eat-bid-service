/**
 * @module 책임: 사업장 칸 수를 정하거나 바꾸는 펼침을 그린다 — 칸 수, 등록한 사업장과 견준 막대, 저장, 지금까지 바꾼 기록(admin-area §6). 폼은
 * 펼칠 때마다 지금 칸 수에서 새로 시작한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useState } from 'react';

import { maxBusinessSlots, type OperatorBusinessSlotsV1Response } from '@/api/operator';
import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { SlotBar } from '@/app/(admin)/admin/customers/_components/slot-bar';
import {
  overCountOf,
  slotChangeText,
  slotUseText
} from '@/app/(admin)/admin/customers/_utils/present-slots';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { CountStepper } from '@/shared/ui/count-stepper';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger
} from '@/shared/ui/popover';

import type { SetSlotsCommand } from '../hooks/use-set-slots';
import { useSlotsForm } from '../hooks/use-slots-form';
import { canSaveSlots } from '../utils/present-account';

/** 펼침에서 보일 기록 수다. 나머지는 아래 `이용권과 칸 이력`에 있다. */
const SHOWN_CHANGES = 5;
/** `칸 늘리기`가 저장된 뒤 사라지면 초점이 이 단추로 온다. */
export const SLOTS_TRIGGER_ID = 'customer-slots-change';
const SAVE_FAILED = customerStateCopy('cell.save-failed').title;

interface SlotsPopoverProps {
  readonly read: OperatorBusinessSlotsV1Response;
  readonly command: SetSlotsCommand;
  readonly today: Temporal.PlainDate;
  readonly className?: string;
}

export function SlotsPopover({ read, command, today, className }: SlotsPopoverProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // 보내는 동안은 닫지 않는다. 닫으면 실패를 말할 자리가 없고, 명령을 비우면 곁의 `칸 늘리기`가 풀린다.
        if (command.isPending) return;
        // 지난번 실패 글이 새로 펼친 창에 남지 않게 한다.
        command.reset();
        setOpen(next);
      }}
    >
      <PopoverTrigger
        id={SLOTS_TRIGGER_ID}
        appearance='plain'
        render={<Button variant='outline' size='sm' className={className} />}
      >
        {read.slots === null ? '칸 수 정하기' : '칸 수 바꾸기'}
      </PopoverTrigger>
      <PopoverContent align='end' className='w-87.5 rounded-panel p-5'>
        <PopoverTitle className='mb-3 text-subhead font-bold'>사업장 칸 수</PopoverTitle>
        <SlotsForm read={read} command={command} onSaved={() => setOpen(false)} />
        <SlotChanges read={read} today={today} />
      </PopoverContent>
    </Popover>
  );
}

function SlotsForm({
  read,
  command,
  onSaved
}: {
  readonly read: OperatorBusinessSlotsV1Response;
  readonly command: SetSlotsCommand;
  readonly onSaved: () => void;
}) {
  const used = read.activeBusinessCount;
  const form = useSlotsForm({
    slots: read.slots,
    used,
    onSubmit: (slots) => command.mutate(slots, { onSuccess: onSaved })
  });
  return (
    <form.AppForm>
      <form.FormFrame blocked={command.isPending} aria-label='사업장 칸 수'>
        <form.AppField name='slots'>
          {(field) => {
            const slots = field.state.value;
            const over = overCountOf({ slots, used });
            return (
              <>
                <CountStepper
                  label='사업장 칸'
                  value={slots}
                  min={1}
                  max={maxBusinessSlots}
                  onChange={field.handleChange}
                />
                <SlotBar slots={slots ?? used} used={used} className='mt-3 h-3 w-full' />
                <p
                  aria-live='polite'
                  className={cn(
                    'mt-1.5 min-h-6 text-label tabular-nums',
                    over > 0 ? 'font-bold text-caution' : 'text-ink-2'
                  )}
                >
                  {slotUseText({ slots, used })}
                </p>
              </>
            );
          }}
        </form.AppField>
        {/* 실패 글이 들어와도 아래 단추가 밀리지 않게 한 줄을 늘 비워 둔다. */}
        <p role='alert' className='my-1.5 min-h-6 text-label font-semibold text-danger'>
          {command.isError ? SAVE_FAILED : null}
        </p>
        <div className='grid grid-cols-2 gap-2'>
          <PopoverClose render={<Button variant='outline' size='sm' />}>취소</PopoverClose>
          <form.Subscribe selector={(state) => state.values.slots}>
            {(slots) => (
              <form.SubmitButton
                size='sm'
                loading={command.isPending}
                disabled={!canSaveSlots(slots, read.slots)}
              >
                {command.isError ? '다시 시도' : '저장'}
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}

function SlotChanges({
  read,
  today
}: {
  readonly read: OperatorBusinessSlotsV1Response;
  readonly today: Temporal.PlainDate;
}) {
  if (read.changes.length === 0) return null;
  return (
    <ul aria-label='칸 수 기록' className='mt-4 grid gap-1.5 border-t border-line pt-3'>
      {read.changes.slice(0, SHOWN_CHANGES).map((change) => (
        <li
          key={change.changedAt}
          className='flex justify-between gap-3 text-table text-ink-2 tabular-nums'
        >
          <span>{momentText(change.changedAt, today)}</span>
          <b className='font-bold text-ink-1'>{slotChangeText(change)}</b>
        </li>
      ))}
    </ul>
  );
}
