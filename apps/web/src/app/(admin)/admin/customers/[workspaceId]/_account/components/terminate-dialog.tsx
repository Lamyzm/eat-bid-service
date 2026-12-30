/**
 * @module 책임: 계정 끄기 창을 그린다 — 끄는 날(지금·고른 날), 값이 끊기는 사업장 수, 사유(기본 없음), 고객 번호를 적어야 눌리는 단추
 * (admin-area §7.1). 운영 화면에서 확인 창은 이것 하나뿐이다. 폼과 명령은 `useTerminateForm`이 가진다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useId, useState } from 'react';

import type { AccountPassTerminationReason } from '@/api/operator';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { useFocusHeadingAfterVanish } from '@/app/(admin)/admin/customers/_hooks/use-focus-heading-after-vanish';
import {
  TERMINATION_REASON_TEXT,
  rejectedTextOf
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import {
  AppDialog,
  AppDialogBody,
  AppDialogClose,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';

import { useTerminateForm } from '../hooks/use-terminate-form';
import { terminationCommandOf, type TerminationValues } from '../utils/present-termination';

const REASONS = (Object.keys(TERMINATION_REASON_TEXT) as AccountPassTerminationReason[]).map(
  (value) => ({ value, label: TERMINATION_REASON_TEXT[value] })
);

interface TerminateDialogProps {
  readonly workspaceId: string;
  readonly name: string;
  /** 등록한 사업장 수다. 켜진 계정에서는 모두 값을 받으므로(ADR 0118) 계정을 끄면 이만큼 끊긴다. */
  readonly businessCount: number;
  /** 계정을 끄면 이 단추가 사라진다. 초점을 보낼 화면 제목이다. */
  readonly headingId: string;
  readonly today: Temporal.PlainDate;
  readonly className?: string;
}

export function TerminateDialog({
  workspaceId,
  name,
  businessCount,
  headingId,
  today,
  className
}: TerminateDialogProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const markSucceeded = useFocusHeadingAfterVanish(headingId);
  const { form, command } = useTerminateForm({
    workspaceId,
    onSaved: () => {
      markSucceeded();
      close();
    }
  });

  // 닫았다 다시 열면 처음부터 고른다. 적어 둔 고객 번호가 남으면 확인이 확인이 아니게 된다.
  function close() {
    setOpen(false);
    command.reset();
    form.reset();
  }

  const failure = command.isError
    ? '계정을 끄지 못했어요. 다시 눌러 주세요.'
    : rejectedTextOf(command.data, today);

  return (
    // 달력을 펴면 창이 화면보다 길어진다. 긴 내용 꼴이라 머리·바닥은 제자리에 두고 본문만 스크롤해 단추가 늘 보인다(#900).
    <AppDialog
      variant='long'
      open={open}
      onOpenChange={(next) => {
        // 보내는 동안은 닫지 않는다. 닫으면 거절한 까닭을 말할 자리가 없다.
        if (command.isPending) return;
        if (next) setOpen(true);
        else close();
      }}
      trigger={
        <Button variant='outline' size='sm' className={className}>
          계정 끄기
        </Button>
      }
    >
      <AppDialogHeader>
        <AppDialogTitle>계정 끄기</AppDialogTitle>
        <p className='text-body text-ink-2'>
          <b className='text-ink-1'>{name}</b> · 고객 {workspaceId}
        </p>
      </AppDialogHeader>
      <form.AppForm>
        {/* 폼은 자리를 차지하지 않는다(contents) — 본문과 바닥이 창의 세로 틀에 바로 걸려야 본문만 스크롤한다. */}
        <form.FormFrame blocked={command.isPending} className='contents'>
          <AppDialogBody>
            <form.AppField name='point'>
              {(field) => {
                const point = field.state.value;
                return (
                  <div className='grid gap-2'>
                    <span id={`${id}-point`} className='text-label text-ink-2'>
                      끄는 날
                    </span>
                    <ChoiceChips
                      labelledBy={`${id}-point`}
                      value={point.choice}
                      onValueChange={(choice) => field.handleChange({ ...point, choice })}
                      choices={[
                        { value: 'now', label: '지금' },
                        {
                          value: 'on',
                          label: '날짜 고르기',
                          hint: point.on === null ? undefined : dateText(point.on, today)
                        }
                      ]}
                    />
                    {point.choice === 'on' ? (
                      <Calendar
                        value={point.on}
                        onValueChange={(on) => field.handleChange({ ...point, on })}
                        min={today}
                        today={today}
                        initialMonth={today.toPlainYearMonth()}
                      />
                    ) : null}
                    {businessCount === 0 ? null : (
                      <LostValues point={point} count={businessCount} today={today} />
                    )}
                  </div>
                );
              }}
            </form.AppField>
            <form.AppField name='reason'>
              {(field) => (
                <div className='grid gap-2'>
                  <span id={`${id}-reason`} className='text-label text-ink-2'>
                    사유
                  </span>
                  <ChoiceChips
                    labelledBy={`${id}-reason`}
                    value={field.state.value}
                    onValueChange={field.handleChange}
                    choices={REASONS}
                  />
                </div>
              )}
            </form.AppField>
            <form.Subscribe selector={(state) => state.values.reason}>
              {(reason) => (
                <form.AppField name='memo'>
                  {(field) => (
                    <field.TextareaField
                      label={`메모${reason === 'other' ? ' (필수)' : ' (선택)'}`}
                      fieldClassName='gap-1.5'
                      labelClassName='text-label text-ink-2'
                      maxLength={500}
                      rows={2}
                    />
                  )}
                </form.AppField>
              )}
            </form.Subscribe>
            <form.AppField name='confirm'>
              {(field) => (
                <field.TextField
                  label={`고객 번호 ${workspaceId} 입력`}
                  fieldClassName='gap-1.5'
                  labelClassName='text-label text-ink-2'
                  inputMode='numeric'
                  autoComplete='off'
                  className='h-10 w-40 text-body tabular-nums'
                  // 되돌릴 수 없는 일이라 칸 안 Enter로 보내지 않는다. 단추 글을 듣지 못한 채 계정을 끄게 된다.
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.preventDefault();
                  }}
                />
              )}
            </form.AppField>
          </AppDialogBody>
          <AppDialogFooter
            message={
              failure === null ? null : (
                <p role='alert' className='text-label font-semibold text-danger'>
                  {failure}
                </p>
              )
            }
          >
            <AppDialogClose />
            <form.Subscribe selector={(state) => state.values}>
              {(values) => (
                <form.SubmitButton
                  className='bg-danger text-on-brand hover:bg-danger/90'
                  disabled={terminationCommandOf(values, workspaceId) === null}
                  loading={command.isPending}
                >
                  계정 끄기
                </form.SubmitButton>
              )}
            </form.Subscribe>
          </AppDialogFooter>
        </form.FormFrame>
      </form.AppForm>
    </AppDialog>
  );
}

/** 계정을 끄면 값이 끊기는 사업장 수다. 고른 날까지는 값을 받으므로 그다음 날을 말한다. */
function LostValues({
  point,
  count,
  today
}: {
  readonly point: TerminationValues['point'];
  readonly count: number;
  readonly today: Temporal.PlainDate;
}) {
  const from =
    point.choice === 'on' && point.on !== null
      ? ` · ${dateText(point.on.add({ days: 1 }), today)}부터`
      : '';
  return (
    <p className='mt-1 flex justify-between gap-3 text-body text-ink-2 tabular-nums'>
      <span>값을 받는 사업장{from}</span>
      <b className='text-ink-1'>
        <span aria-hidden>{count}곳 → 0곳</span>
        <span className='sr-only'>{count}곳에서 0곳으로</span>
      </b>
    </p>
  );
}
