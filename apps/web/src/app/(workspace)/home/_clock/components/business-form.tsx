/** @module 책임: 사업장이 없는 계정의 시계 칸에서 사업자번호를 받는다. 등록하면 이 자리가 그 사업장의 시계로 바뀐다. */
'use client';

import { useBusinessForm } from '../hooks/use-business-form';
import { businessNumberError, registerFailureText } from '../utils/register-business';

export function BusinessForm() {
  const { form, register } = useBusinessForm();
  return (
    <form.AppForm>
      <form.FormFrame blocked={register.isPending} className='grid gap-3'>
        <p className='pb-1 text-title font-extrabold text-balance'>
          사업자번호를 넣으면 지난 결과를 볼 수 있어요
        </p>
        <form.AppField
          name='businessNumber'
          validators={{ onSubmit: ({ value }) => businessNumberError(value) }}
        >
          {(field) => (
            <field.TextField
              label='사업자등록번호'
              labelClassName='sr-only'
              fieldClassName='peer gap-3'
              inputMode='numeric'
              autoComplete='off'
              placeholder='사업자번호 10자리'
              className='w-full'
            />
          )}
        </form.AppField>
        <form.SubmitButton
          data-tile-tone='sky'
          loading={register.isPending}
          loadingLabel='추가하는 중…'
          className='bg-tile-ink text-tile-ground hover:bg-tile-ink/90'
        >
          사업장 추가
        </form.SubmitButton>
        {/* 한 줄 높이를 미리 비워 두고, 칸의 오류 글이 뜨면 그 자리를 내준다. 어느 글이 생겨도 적던 입력칸이 밀리지 않는다. */}
        <p role='alert' className='min-h-lh text-label peer-data-[invalid=true]:hidden'>
          {register.isError ? registerFailureText(register.error) : null}
        </p>
      </form.FormFrame>
    </form.AppForm>
  );
}
