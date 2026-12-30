/**
 * @module 책임: 계정 켜기 폼을 그린다 — 이용 기간과 만료일, 사유, 사업장 칸 수, 접어 둔 입금자·메모를 한 번에 저장한다(admin-area §5, PDR-0044).
 * 켜지면 이 화면이 고객 한 명 화면으로 바뀌므로 초점을 고객 이름으로 보낸다.
 */
'use client';

import { Temporal } from '@eatbid/domain';

import { grantAccountPass, maxBusinessSlots } from '@/api/operator';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  PassNoteFields,
  PassReasonField,
  PassTermField
} from '@/app/(admin)/admin/customers/[workspaceId]/_components/pass-fields';
import { usePassForm } from '@/app/(admin)/admin/customers/[workspaceId]/_hooks/use-pass-form';
import {
  enableCommandOf,
  type EnableCommand
} from '@/app/(admin)/admin/customers/[workspaceId]/_utils/pass-form';
import { useFocusHeadingAfterVanish } from '@/app/(admin)/admin/customers/_hooks/use-focus-heading-after-vanish';
import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { rejectionText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { overCountOf, slotUseText } from '@/app/(admin)/admin/customers/_utils/present-slots';
import { cn } from '@/shared/lib/cn';
import { CountStepper } from '@/shared/ui/count-stepper';

interface EnableFormProps {
  readonly workspaceId: string;
  /** 등록한 사업장 수다. 칸 수는 이 수에서 시작한다. */
  readonly used: number;
  /** 전에 정한 칸 수다. 켠 것을 취소한 계정에만 있다. */
  readonly slots: number | null;
  /** 켜지면 초점을 보낼 화면 제목이다. */
  readonly headingId: string;
  /** 서버가 읽은 시각이다. 만료일을 여기서부터 센다. */
  readonly asOf: string;
}

export function EnableForm({ workspaceId, used, slots, headingId, asOf }: EnableFormProps) {
  const now = Temporal.Instant.from(asOf);
  const today = kstDateOf(now);
  const markSucceeded = useFocusHeadingAfterVanish(headingId);
  const command = usePassCommand((next: EnableCommand) => grantAccountPass(workspaceId, next), {
    quiet: true,
    onSaved: markSucceeded
  });
  const form = usePassForm({
    lastMonths: null,
    slots: slots ?? Math.max(1, used),
    onSubmit: (values) => {
      const next = enableCommandOf(values);
      if (next !== null) command.mutate(next);
    }
  });
  const failure = command.isError
    ? '계정을 켜지 못했어요'
    : command.data?.kind === 'rejected'
      ? rejectionText(command.data.rejection, today)
      : null;
  return (
    <form.AppForm>
      <form.FormFrame blocked={command.isPending} aria-label='계정 켜기' className='grid gap-4'>
        <PassTermField
          form={form}
          base={{ now, liveEndsAt: null }}
          today={today}
          expiryLabel='만료일'
          large
        />
        <PassReasonField form={form} large />
        <form.AppField name='slots'>
          {(field) => (
            <SlotsField value={field.state.value} used={used} onChange={field.handleChange} />
          )}
        </form.AppField>
        <PassNoteFields form={form} />
        <div className='grid gap-1.5'>
          {/* 실패 글이 들어와도 아래 단추가 밀리지 않게 한 줄을 늘 비워 둔다. */}
          <p role='alert' className='min-h-6 text-label font-semibold text-danger'>
            {failure}
          </p>
          <form.Subscribe selector={(state) => state.values}>
            {(values) => (
              <form.SubmitButton
                className='h-13.5 w-full text-body'
                loading={command.isPending}
                disabled={enableCommandOf(values) === null}
              >
                {command.isError ? '다시 시도' : '계정 켜기'}
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}

function SlotsField({
  value,
  used,
  onChange
}: {
  readonly value: number | null;
  readonly used: number;
  readonly onChange: (value: number | null) => void;
}) {
  const over = value === null ? 0 : overCountOf({ slots: value, used });
  return (
    <div className='flex items-center justify-between gap-3'>
      <div className='grid gap-0.5'>
        <span aria-hidden className='text-label font-semibold text-ink-2'>
          사업장 칸
        </span>
        <span
          aria-live='polite'
          className={cn(
            'text-label tabular-nums',
            over > 0 ? 'font-bold text-caution' : 'text-ink-1'
          )}
        >
          {value === null ? `등록 ${used}곳` : slotUseText(value, used)}
        </span>
      </div>
      <CountStepper
        label='사업장 칸'
        value={value}
        min={1}
        max={maxBusinessSlots}
        onChange={onChange}
        className='w-44 shrink-0'
      />
    </div>
  );
}
