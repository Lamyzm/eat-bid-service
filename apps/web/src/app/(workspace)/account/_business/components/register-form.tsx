/** @module 책임: 사업자등록번호를 적어 사업장을 추가하는 폼을 그린다. 사업장이 없는 칸과 펼친 칸의 왼쪽이 함께 쓴다. */
'use client';

import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { useRegisterForm } from '../hooks/use-register-form';
import {
  businessNumberError,
  registerFailureText,
  typedBusinessNumber
} from '../utils/business-register';

export function RegisterForm({
  initialNumber,
  onRegistered
}: {
  /** 확장이 넘긴 번호다. 없으면 빈 칸이다. 바뀌면 부르는 쪽이 `key`로 폼을 새로 세운다. */
  readonly initialNumber: string;
  readonly onRegistered: (businessNumber: string) => void;
}) {
  const { canWrite } = useAccountScope();
  const { form, register } = useRegisterForm({ initialNumber, onRegistered });
  return (
    <form.AppForm>
      <form.FormFrame blocked={register.isPending} className='grid w-full max-w-sm gap-3'>
        <form.AppField
          name='businessNumber'
          validators={{ onSubmit: ({ value }) => businessNumberError(value) }}
          listeners={{
            onChange: ({ value, fieldApi }) => {
              const typed = typedBusinessNumber(value);
              if (typed !== value) fieldApi.setValue(typed);
            }
          }}
        >
          {(field) => (
            <field.TextField
              label='사업자등록번호'
              fieldClassName='peer gap-2'
              inputMode='numeric'
              autoComplete='off'
              placeholder='숫자 10자리'
              className='bg-panel font-bold tabular-nums'
              disabled={!canWrite}
            />
          )}
        </form.AppField>
        <form.SubmitButton
          loading={register.isPending}
          loadingLabel='추가하는 중…'
          disabled={!canWrite}
          className='bg-tile-ink text-tile-ground hover:bg-tile-ink/90'
        >
          사업장 추가
        </form.SubmitButton>
        {/* 한 줄 높이를 미리 비워 두고, 칸의 오류 글이 뜨면 그 자리를 내준다. 어느 글이 생겨도 적던 칸이 밀리지 않는다. */}
        <p
          role='alert'
          className='min-h-lh text-label font-semibold peer-data-[invalid=true]:hidden'
        >
          {register.isError ? registerFailureText(register.error) : null}
          {canWrite ? null : '사업장 추가는 관리자만 할 수 있어요.'}
        </p>
      </form.FormFrame>
    </form.AppForm>
  );
}
