/**
 * @module 책임: 전화하지 않을 업체로 표시하고 푸는 판과 그 이유, 바꾼 기록을 그린다(admin-ia spec §1.4, #1689). 표시하면 서버가 같은 거래로 다시 연락할 날을
 * 비우고, 연락 기록 판은 표시된 동안 날 칸을 두지 않는다. 이유 칸의 값과 오류는 TanStack Form이 소유한다(ADR 0023).
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useId, useState, type Ref } from 'react';

import { operatorFirmDeclineReasonMaxLength, type OperatorFirmDeclineChange } from '@/api/operator';
import { dateText, kstDayOf } from '@/shared/lib/kst-text';
import { Button } from '@/shared/ui/button';
import { useAppForm } from '@/shared/ui/form';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useSetDecline } from '../hooks/use-firm';
import { useReplacementFocus } from '@/app/(admin)/admin/firms/_hooks/use-replacement-focus';
import { declineChangeText, declineStanding } from '../utils/present-firm';

const SAVE_FAILED = customerStateCopy('cell.save-failed').title;
const WRITE_REASON = '이유를 적어 주세요';

interface DeclinePanelProps {
  readonly supplierPartyId: string;
  readonly changes: readonly OperatorFirmDeclineChange[];
  readonly today: Temporal.PlainDate;
}

export function DeclinePanel({ supplierPartyId, changes, today }: DeclinePanelProps) {
  const id = useId();
  const save = useSetDecline(supplierPartyId);
  const standing = declineStanding(changes);
  const { replacement, expectChange, forgetChange } = useReplacementFocus(standing.kind);

  return (
    <section
      aria-labelledby={`${id}-title`}
      className='grid content-start gap-3 rounded-panel bg-panel px-4 py-4 text-body'
    >
      <h2 id={`${id}-title`} className='font-bold'>
        전화하지 않을 업체
      </h2>
      {standing.kind === 'on' ? (
        <>
          <div className='grid gap-0.5'>
            <p className='text-control text-ink-2'>
              이유 <span className='font-semibold text-ink-1'>{standing.reason}</span>
            </p>
            <p className='text-label text-ink-3 tabular-nums'>
              {dateText(kstDayOf(standing.since))}에 표시
            </p>
          </div>
          <LoadingButton
            ref={replacement}
            variant='outline'
            loading={save.isPending}
            onClick={() => {
              expectChange();
              save.mutate({ declined: false }, { onError: forgetChange });
            }}
          >
            다시 전화할 업체로 바꾸기
          </LoadingButton>
        </>
      ) : (
        <DeclineReasonForm
          saving={save.isPending}
          submitRef={replacement}
          onSubmit={(reason) => {
            expectChange();
            save.mutate({ declined: true, reason }, { onError: forgetChange });
          }}
        />
      )}
      {save.isError ? (
        <p role='alert' className='text-label text-danger'>
          {SAVE_FAILED}
        </p>
      ) : null}
      {changes.length === 0 ? null : <DeclineHistory changes={changes} today={today} />}
    </section>
  );
}

interface DeclineReasonFormProps {
  readonly saving: boolean;
  readonly submitRef: Ref<HTMLButtonElement>;
  /** 앞뒤 빈칸을 덜어 낸, 비어 있지 않은 이유를 받는다. */
  readonly onSubmit: (reason: string) => void;
}

function DeclineReasonForm({ saving, submitRef, onSubmit }: DeclineReasonFormProps) {
  const form = useAppForm({
    defaultValues: { reason: '' },
    onSubmit: ({ value }) => onSubmit(value.reason.trim())
  });
  return (
    <form.AppForm>
      <form.FormFrame
        blocked={saving}
        aria-label='전화하지 않을 업체로 표시'
        className='grid gap-3'
      >
        <form.AppField
          name='reason'
          validators={{
            onSubmit: ({ value }) => (value.trim() === '' ? WRITE_REASON : undefined)
          }}
        >
          {(field) => (
            <field.TextField
              label='이유'
              fieldClassName='gap-1.5'
              labelClassName='text-label text-ink-2'
              autoComplete='off'
              maxLength={operatorFirmDeclineReasonMaxLength}
              className='h-11'
            />
          )}
        </form.AppField>
        <form.SubmitButton ref={submitRef} variant='outline' loading={saving}>
          전화하지 않을 업체로 표시
        </form.SubmitButton>
      </form.FormFrame>
    </form.AppForm>
  );
}

function DeclineHistory({ changes, today }: Pick<DeclinePanelProps, 'changes' | 'today'>) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className='border-t border-line pt-2'>
      <Button
        variant='ghost'
        size='sm'
        className='-ms-3 px-3 text-ink-2'
        aria-expanded={shown}
        aria-controls={shown ? id : undefined}
        onClick={() => setShown((now) => !now)}
      >
        바꾼 기록 {changes.length}건
      </Button>
      {shown ? (
        <ul id={id} className='grid gap-1 pt-1'>
          {changes.map((change, index) => (
            <li key={`${change.changedAt}-${index}`} className='text-label text-ink-3 tabular-nums'>
              {declineChangeText(change, today)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
