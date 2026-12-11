/**
 * @module 책임: 이용권 해지 확인 창을 그린다 — 지금 기간과 뒤에 연장한 기간, 해지일(즉시·N달 뒤·날짜), 해지 사유(기본 없음), 결과 상자,
 * 고객 번호를 적어야 눌리는 단추(admin-area §7.1). 운영 화면에서 확인 창은 이것 하나뿐이다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useId, useState } from 'react';

import {
  terminateAccountPass,
  type AccountPass,
  type AccountPassTerminationPoint,
  type AccountPassTerminationReason
} from '@/api/operator';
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
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Textarea } from '@/shared/ui/textarea';

import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  TERMINATION_REASON_TEXT,
  rejectionText
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { lastExpiry, passLineText, terminationExpiry } from '../utils/present-pass';

type PointChoice = 'now' | '1' | '3' | 'on';

interface TerminateDialogProps {
  readonly workspaceId: string;
  readonly name: string;
  readonly loginEmails: readonly string[];
  readonly live: readonly AccountPass[];
  readonly now: Temporal.Instant;
  readonly today: Temporal.PlainDate;
}

function pointOf(
  choice: PointChoice,
  on: Temporal.PlainDate | null
): AccountPassTerminationPoint | null {
  if (choice === 'now') return { kind: 'now' };
  if (choice === 'on') return on === null ? null : { kind: 'on', expiresOn: on.toString() };
  return { kind: 'months', months: Number(choice) };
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
  const [choice, setChoice] = useState<PointChoice | null>(null);
  const [on, setOn] = useState<Temporal.PlainDate | null>(null);
  const [reason, setReason] = useState<AccountPassTerminationReason | null>(null);
  const [memo, setMemo] = useState('');
  const [confirm, setConfirm] = useState('');
  const command = usePassCommand((point: AccountPassTerminationPoint) =>
    terminateAccountPass(workspaceId, {
      confirmWorkspaceId: confirm.trim(),
      point,
      reason: reason ?? 'other',
      ...(memo.trim() === '' ? {} : { memo: memo.trim() })
    })
  );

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
  const point = choice === null ? null : pointOf(choice, on);
  const expiry =
    point === null || point.kind === 'now'
      ? null
      : point.kind === 'on'
        ? on
        : terminationExpiry({ kind: 'months', months: point.months }, now);
  const ready =
    point !== null &&
    reason !== null &&
    confirm.trim() === workspaceId &&
    (reason !== 'other' || memo.trim() !== '');
  const rejected =
    command.data?.kind === 'rejected' ? rejectionText(command.data.rejection, today) : null;
  // 해지일을 고르기 전에는 무엇을 할지 정해지지 않았으니 단추도 `해지`만 말한다.
  const action =
    point === null
      ? '해지'
      : expiry === null
        ? '즉시 해지'
        : `만료일 ${dateText(expiry, today)}로 해지`;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) return;
        // 닫았다 다시 열면 다른 고객·다른 결정처럼 처음부터 고른다. 적어 둔 고객 번호가 남으면 확인이 확인이 아니게 된다.
        command.reset();
        setChoice(null);
        setOn(null);
        setReason(null);
        setMemo('');
        setConfirm('');
      }}
    >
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
        <div className='grid gap-1.5'>
          <span id={`${id}-point`} className='text-label text-ink-2'>
            해지일
          </span>
          <ChoiceChips
            labelledBy={`${id}-point`}
            value={choice}
            onValueChange={setChoice}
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
                hint: on === null ? undefined : dateText(on, today)
              }
            ]}
          />
          {choice === 'on' ? (
            <Calendar
              value={on}
              onValueChange={setOn}
              min={today}
              today={today}
              initialMonth={kstDateOf(now).toPlainYearMonth()}
            />
          ) : null}
        </div>
        <div className='grid gap-1.5'>
          <span id={`${id}-reason`} className='text-label text-ink-2'>
            해지 사유
          </span>
          <ChoiceChips
            labelledBy={`${id}-reason`}
            value={reason}
            onValueChange={setReason}
            choices={(Object.keys(TERMINATION_REASON_TEXT) as AccountPassTerminationReason[]).map(
              (value) => ({
                value,
                label: TERMINATION_REASON_TEXT[value]
              })
            )}
          />
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor={`${id}-memo`} className='text-label text-ink-2'>
            메모{reason === 'other' ? ' (필수)' : ' (선택)'}
          </Label>
          <Textarea
            id={`${id}-memo`}
            value={memo}
            maxLength={500}
            rows={2}
            onChange={(event) => setMemo(event.target.value)}
          />
        </div>
        <div className='rounded-control bg-caution-weak px-3.5 py-3 text-body text-ink-1'>
          <b className='mb-1 block'>해지하면</b>
          <ul className='list-disc ps-5 break-keep text-pretty'>
            <li>
              {expiry === null ? '지금부터' : `${dateText(expiry.add({ days: 1 }), today)}부터`} 이
              고객 사업장에 값이 나가지 않아요
            </li>
            {live.length > 1 ? <li>해지일 뒤의 연장한 기간도 함께 없어져요</li> : null}
          </ul>
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor={`${id}-confirm`} className='text-label text-ink-2'>
            확인하려면 고객 번호를 적어 주세요
          </Label>
          <Input
            id={`${id}-confirm`}
            value={confirm}
            inputMode='numeric'
            autoComplete='off'
            onChange={(event) => setConfirm(event.target.value)}
            className='h-10 w-40 text-body tabular-nums'
          />
        </div>
        {rejected === null ? null : (
          <p role='alert' className='text-label text-danger'>
            {rejected}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant='outline' size='sm' />}>닫기</DialogClose>
          <LoadingButton
            size='sm'
            className='bg-danger text-on-brand hover:bg-danger/90'
            disabled={!ready}
            loading={command.isPending}
            onClick={() => {
              if (point === null) return;
              command.mutate(point, {
                onSuccess: (outcome) => {
                  if (outcome.kind === 'saved') setOpen(false);
                }
              });
            }}
          >
            {action}
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
