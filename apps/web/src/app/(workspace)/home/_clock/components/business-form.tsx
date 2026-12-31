/** @module 책임: 사업장이 없는 계정의 시계 칸에서 사업자번호를 받는다. 등록하면 이 자리가 그 사업장의 오늘로 바뀐다. */
'use client';

import { useBusinessForm } from '../hooks/use-business-form';
import { businessNumberError, registerFailureText } from '../utils/register-business';

export function BusinessForm() {
  const { form, register } = useBusinessForm();
  return (
    <form.AppForm>
      <form.FormFrame
        blocked={register.isPending}
        className='grid grid-cols-[minmax(0,15rem)_auto] items-start justify-start gap-x-2 gap-y-1'
      >
        <form.AppField
          name='businessNumber'
          validators={{ onSubmit: ({ value }) => businessNumberError(value) }}
        >
          {(field) => (
            <field.TextField
              label='사업자등록번호'
              labelClassName='sr-only'
              fieldClassName='peer gap-1'
              inputMode='numeric'
              autoComplete='off'
              placeholder='사업자번호 10자리'
              className='h-11 w-full rounded-cta bg-panel px-3.5 font-semibold'
            />
          )}
        </form.AppField>
        <form.SubmitButton
          loading={register.isPending}
          loadingLabel='추가하는 중…'
          className='h-11 rounded-cta bg-(--eb-tile-blue-action) px-3.5 text-label font-bold text-tile-ink hover:bg-(--eb-tile-blue-action-hover)'
        >
          사업장 추가
        </form.SubmitButton>
        {/* 한 줄 높이를 미리 비워 두고, 칸의 오류 글이 뜨면 그 자리를 내준다. 어느 글이 생겨도 적던 입력칸이 밀리지 않는다. */}
        <p
          role='alert'
          className='col-span-full min-h-lh text-label peer-data-[invalid=true]:hidden'
        >
          {register.isError ? registerFailureText(register.error) : null}
        </p>
      </form.FormFrame>
    </form.AppForm>
  );
}
