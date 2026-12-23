/** @module 책임: 칸 안에 놓인 입력칸과 단추의 표본이다. 적은 번호는 어디에도 보내지 않고, 단추가 눌렸다는 것만 글로 알린다. */
'use client';

import { useState } from 'react';

import { useAppForm } from '@/shared/ui/form';

/** 내 계정의 `사업장 추가`와 같은 글이다. */
const NUMBER_ERROR = '숫자 열 자리 사업자등록번호를 확인해 주세요.';

export function StartForm() {
  const [sentNumber, setSentNumber] = useState<string | null>(null);
  const form = useAppForm({
    defaultValues: { number: '' },
    onSubmit: ({ value }) => setSentNumber(value.number)
  });
  return (
    <form.AppForm>
      <form.FormFrame className='grid gap-3'>
        <p className='pb-1 text-title font-extrabold text-balance'>
          사업자번호를 적으면 지난 결과부터 나와요
        </p>
        <form.AppField
          name='number'
          validators={{
            onSubmit: ({ value }) => (/^\d{10}$/.test(value) ? undefined : NUMBER_ERROR)
          }}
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
          className='bg-tile-ink text-tile-ground hover:bg-tile-ink/90'
        >
          사업장 추가
        </form.SubmitButton>
        {/* 한 줄 높이를 미리 비워 두고, 오류 글이 뜨면 그 자리를 내준다. 어느 글이 생겨도 적던 입력칸이 밀리지 않는다. */}
        <p role='status' className='min-h-lh text-label peer-data-[invalid=true]:hidden'>
          {/* 알림은 보낸 번호가 칸에 그대로 있을 때만 보인다. 고친 번호 옆에 앞서 보낸 결과가 남지 않는다. */}
          <form.Subscribe selector={(state) => state.values.number === sentNumber}>
            {(isSent) => (isSent ? '미리 보기라 실제로 추가되지는 않아요' : null)}
          </form.Subscribe>
        </p>
      </form.FormFrame>
    </form.AppForm>
  );
}
