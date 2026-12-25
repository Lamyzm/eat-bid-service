/** @module 책임: 사업자등록번호를 적어 사업장을 추가하는 폼을 그린다. 사업장이 없는 칸과 펼친 칸의 왼쪽이 함께 쓴다. */
'use client';

import { useBusinesses } from '@/app/(workspace)/account/_hooks/use-account-reads';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { valueOrNull } from '@/app/(workspace)/account/_utils/read-state';
import { useRegisterForm } from '../hooks/use-register-form';
import {
  businessNumberError,
  registerFailureText,
  typedBusinessNumber
} from '../utils/business-register';

export function RegisterForm({
  initialNumber,
  announce
}: {
  /** 확장이 넘긴 번호다. 없으면 빈 칸이다. 새로 받으면 부르는 쪽이 `key`로 폼을 새로 세운다. */
  readonly initialNumber: string;
  readonly announce: (businessNumber: string | null) => void;
}) {
  const { canWrite } = useAccountScope();
  const registered = valueOrNull(useBusinesses())?.businesses ?? null;
  const { form, register } = useRegisterForm({ initialNumber, announce });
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
        {/* 한 줄 높이를 미리 비워 두고, 칸의 오류 글이 뜨면 그 자리를 내준다. 어느 글이 생겨도 칸과 단추가 밀리지 않는다. */}
        <p
          role='alert'
          className='-mt-1 min-h-lh text-label font-semibold peer-data-[invalid=true]:hidden'
        >
          {register.isError
            ? registerFailureText(register.error, register.variables, registered)
            : null}
          {canWrite ? null : '사업장 추가는 관리자만 할 수 있어요.'}
        </p>
        <form.SubmitButton
          loading={register.isPending}
          loadingLabel='추가하는 중…'
          disabled={!canWrite}
          className='bg-tile-ink text-tile-ground hover:bg-tile-ink/90'
        >
          사업장 추가
        </form.SubmitButton>
      </form.FormFrame>
    </form.AppForm>
  );
}
