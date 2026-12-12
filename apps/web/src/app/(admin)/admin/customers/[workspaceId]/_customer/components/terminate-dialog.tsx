/**
 * @module 책임: 이용권 해지 확인 창을 그린다 — 지금 기간과 뒤에 연장한 기간, 해지일(즉시·N달 뒤·날짜), 해지 사유(기본 없음), 결과 상자,
 * 고객 번호를 적어야 눌리는 단추(admin-area §7.1). 운영 화면에서 확인 창은 이것 하나뿐이다. 폼과 명령은 `useTerminateForm`이 가진다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useId, useState } from 'react';

import type { AccountPass, AccountPassTerminationReason } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/shared/ui/dialog';

import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  TERMINATION_REASON_TEXT,
  rejectionText
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { useTerminateForm } from '../hooks/use-terminate-form';
import {
  lastExpiry,
  passLineText,
  terminationCommandOf,
  terminationExpiry,
  terminationPointExpiry,
  terminationPointOf
} from '../utils/present-pass';

interface TerminateDialogProps {
  readonly workspaceId: string;
  readonly name: string;
  readonly loginEmails: readonly string[];
  readonly live: readonly AccountPass[];
  readonly now: Temporal.Instant;
  readonly today: Temporal.PlainDate;
}

export function TerminateDialog({
  workspaceId,
  name,
  loginEmails,
  live,
  now,
  today
}: TerminateDialogProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const { form, command } = useTerminateForm({ workspaceId, onSaved: () => changeOpen(false) });

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) return;
    // 닫았다 다시 열면 다른 고객·다른 결정처럼 처음부터 고른다. 적어 둔 고객 번호가 남으면 확인이 확인이 아니게 된다.
    command.reset();
    form.reset();
  }

  const last = lastExpiry(live);
  // 해지일은 이용권의 마지막 만료일 뒤일 수 없다. 그 뒤로 가는 `N달 뒤`는 고를 거리가 아니라 고르기에서 뺀다.
  const monthChoices = (['1', '3'] as const).filter(
    (months) =>
      last !== null &&
      Temporal.PlainDate.compare(
        terminationExpiry({ kind: 'months', months: Number(months) }, now),
        last
      ) < 0
  );
  const rejected =
    command.data?.kind === 'rejected' ? rejectionText(command.data.rejection, today) : null;

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger
        render={<Button variant='ghost' size='sm' className='text-danger hover:text-danger' />}
      >
        해지
      </DialogTrigger>
      <DialogContent className='gap-4 sm:max-w-read'>
        <DialogHeader>
          <DialogTitle className='text-title font-bold'>이용권 해지</DialogTitle>
        </DialogHeader>
        <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-body'>
          <dt className='text-ink-3'>고객</dt>
          <dd className='font-bold'>
            {name} · 고객 {workspaceId}
          </dd>
          <dt className='text-ink-3'>로그인</dt>
          <dd>{loginEmails.join(', ') || '–'}</dd>
          <dt className='text-ink-3'>지금 기간</dt>
          <dd className='tabular-nums'>
            {live[0] === undefined ? '–' : passLineText(live[0], today)}
          </dd>
          {live.slice(1).map((pass) => (
            <div key={pass.accountPassId} className='contents'>
              <dt className='text-ink-3'>뒤에 연장한 기간</dt>
              <dd className='tabular-nums'>{passLineText(pass, today)}</dd>
            </div>
          ))}
        </dl>
        <form.AppForm>
          <form.FormFrame blocked={command.isPending} className='grid gap-4'>
            <form.AppField name='point'>
              {(field) => {
                const point = field.state.value;
                return (
                  <div className='grid gap-1.5'>
                    <span id={`${id}-point`} className='text-label text-ink-2'>
                      해지일
                    </span>
                    <ChoiceChips
                      labelledBy={`${id}-point`}
                      value={point.choice}
                      onValueChange={(choice) => field.handleChange({ ...point, choice })}
                      choices={[
                        { value: 'now', label: '즉시 해지' },
                        ...monthChoices.map((months) => ({
                          value: months,
                          label: `${months}달 뒤`,
                          hint: `만료일 ${dateText(terminationExpiry({ kind: 'months', months: Number(months) }, now), today)}`
                        })),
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
                        initialMonth={kstDateOf(now).toPlainYearMonth()}
                      />
                    ) : null}
                  </div>
                );
              }}
            </form.AppField>
            <form.AppField name='reason'>
              {(field) => (
                <div className='grid gap-1.5'>
                  <span id={`${id}-reason`} className='text-label text-ink-2'>
                    해지 사유
                  </span>
                  <ChoiceChips
                    labelledBy={`${id}-reason`}
                    value={field.state.value}
                    onValueChange={field.handleChange}
                    choices={(
                      Object.keys(TERMINATION_REASON_TEXT) as AccountPassTerminationReason[]
                    ).map((value) => ({
                      value,
                      label: TERMINATION_REASON_TEXT[value]
                    }))}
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
            <form.Subscribe selector={(state) => state.values.point}>
              {(point) => {
                const expiry = terminationPointExpiry(point, now);
                return (
                  <div className='rounded-control bg-caution-weak px-3.5 py-3 text-body text-ink-1'>
                    <b className='mb-1 block'>해지하면</b>
                    <ul className='list-disc ps-5 break-keep text-pretty'>
                      <li>
                        {expiry === null
                          ? '지금부터'
                          : `${dateText(expiry.add({ days: 1 }), today)}부터`}{' '}
                        이 고객 사업장에 값이 나가지 않아요
                      </li>
                      {live.length > 1 ? <li>해지일 뒤의 연장한 기간도 함께 없어져요</li> : null}
                    </ul>
                  </div>
                );
              }}
            </form.Subscribe>
            <form.AppField name='confirm'>
              {(field) => (
                <field.TextField
                  label='확인하려면 고객 번호를 적어 주세요'
                  fieldClassName='gap-1.5'
                  labelClassName='text-label text-ink-2'
                  inputMode='numeric'
                  autoComplete='off'
                  className='h-10 w-40 text-body tabular-nums'
                  // 되돌릴 수 없는 해지는 칸 안 Enter로 보내지 않는다. 낭독기 사용자는 단추 글("만료일 …로 해지")을 듣지 못한 채 보내게 된다.
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.preventDefault();
                  }}
                />
              )}
            </form.AppField>
            {rejected === null ? null : (
              <p role='alert' className='text-label text-danger'>
                {rejected}
              </p>
            )}
            <DialogFooter>
              <DialogClose render={<Button variant='outline' size='sm' />}>닫기</DialogClose>
              <form.Subscribe selector={(state) => state.values}>
                {(values) => {
                  const expiry = terminationPointExpiry(values.point, now);
                  // 해지일을 고르기 전에는 무엇을 할지 정해지지 않았으니 단추도 `해지`만 말한다.
                  const action =
                    terminationPointOf(values.point) === null
                      ? '해지'
                      : expiry === null
                        ? '즉시 해지'
                        : `만료일 ${dateText(expiry, today)}로 해지`;
                  return (
                    <form.SubmitButton
                      size='sm'
                      className='bg-danger text-on-brand hover:bg-danger/90'
                      disabled={terminationCommandOf(values, workspaceId) === null}
                      loading={command.isPending}
                    >
                      {action}
                    </form.SubmitButton>
                  );
                }}
              </form.Subscribe>
            </DialogFooter>
          </form.FormFrame>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}
