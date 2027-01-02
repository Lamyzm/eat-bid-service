/** @module 책임: 번호 칸의 본문에 붙여넣는 칸, 번호가 없는 까닭, 적은 번호 가운데 하나를 같은 높이로 그린다(#1685). */
import { customerStateCopy } from '@eatbid/state-words';

import { Icons } from '@/shared/ui/icons';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { PhoneCellControl } from '../hooks/use-phone-cell';
import { phoneNumberError } from '../utils/phone-number';
import type { PhoneCell } from '../utils/present-phones';

const NOT_SENT = customerStateCopy('cell.save-failed').title;

interface PhoneCellBodyProps {
  readonly cell: PhoneCell;
  readonly control: PhoneCellControl;
  readonly choosing: boolean;
}

export function PhoneCellBody({ cell, control, choosing }: PhoneCellBodyProps) {
  if (control.writing) return <Writing cell={cell} control={control} />;
  if (control.saved !== null) {
    return <Saved control={control} saved={control.saved} choosing={choosing} />;
  }
  return (
    <p className='flex min-h-10 items-center text-control text-ink-2'>
      {noteOf(cell, control) ?? '번호 없음'}
    </p>
  );
}

function noteOf({ standing }: PhoneCell, { failed, theirs }: PhoneCellControl): string | undefined {
  if (failed !== null) return NOT_SENT;
  if (theirs !== null) return `다른 담당자가 저장한 번호 ${theirs}`;
  return standing.kind === 'cleared' ? standing.reason : undefined;
}

function Writing({ cell, control }: Pick<PhoneCellBodyProps, 'cell' | 'control'>) {
  const { form, replacement, sending, blocked, leave } = control;
  return (
    <form.AppForm>
      <form.FormFrame blocked={blocked} aria-label={`${cell.name} 번호 저장`}>
        <form.AppField
          name='number'
          validators={{ onSubmit: ({ value }) => phoneNumberError(value) }}
        >
          {(field) => (
            <field.TextField
              ref={replacement}
              label={`${cell.name} 번호`}
              labelClassName='sr-only'
              fieldClassName='gap-0.5'
              description={field.state.meta.errors.length > 0 ? undefined : noteOf(cell, control)}
              // 저장을 누른 뒤 고친 글은 답이 오면 사라진다.
              readOnly={sending === 'save'}
              onBlur={leave}
              inputMode='tel'
              autoComplete='off'
              placeholder='번호 붙여넣기'
              className='h-10 px-3 tabular-nums'
              actions={
                <form.SubmitButton
                  size='sm'
                  variant='outline'
                  loading={sending === 'save'}
                  disabled={blocked}
                >
                  저장
                </form.SubmitButton>
              }
            />
          )}
        </form.AppField>
      </form.FormFrame>
    </form.AppForm>
  );
}

function Saved({
  control,
  saved,
  choosing
}: Pick<PhoneCellBodyProps, 'control' | 'choosing'> & {
  readonly saved: NonNullable<PhoneCellControl['saved']>;
}) {
  const { replacement, sending, failed, blocked, choose } = control;
  return (
    <div className='flex items-center gap-2'>
      <div className='min-w-0 flex-1'>
        <p className='text-body leading-snug font-extrabold tabular-nums'>{saved.phoneNumber}</p>
        {failed === null ? (
          <p className='text-label text-ink-2 tabular-nums'>{saved.confirmed}</p>
        ) : (
          <p role='alert' className='text-label text-danger'>
            {NOT_SENT}
          </p>
        )}
      </div>
      {saved.chosen ? (
        <p className='flex min-h-10 items-center gap-1 text-label font-bold text-brand-strong'>
          <Icons.check aria-hidden className='size-4' />
          전화 걸 번호
        </p>
      ) : (
        <LoadingButton
          ref={replacement}
          size='sm'
          variant={choosing ? 'default' : 'outline'}
          loading={sending === 'choose'}
          disabled={blocked}
          focusableWhenDisabled
          onClick={choose}
        >
          이 번호 쓰기
        </LoadingButton>
      )}
    </div>
  );
}
