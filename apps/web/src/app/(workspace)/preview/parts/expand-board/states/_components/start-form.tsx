/** @module 책임: 칸 안에 놓인 입력칸과 단추의 표본이다. 적은 번호는 어디에도 보내지 않고, 단추가 눌렸다는 것만 글로 알린다. */
'use client';

import { useState } from 'react';

import { useAppForm } from '@/shared/ui/form';

export function StartForm() {
  const [isSent, setIsSent] = useState(false);
  const form = useAppForm({
    defaultValues: { number: '' },
    onSubmit: () => setIsSent(true)
  });
  return (
    <form.AppForm>
      <form.FormFrame className='grid gap-3'>
        <p className='pb-1 text-title font-extrabold text-balance'>
          사업자번호를 적으면 지난 결과부터 나와요
        </p>
        <form.AppField name='number'>
          {(field) => (
            <field.TextField
              label='사업자번호'
              labelClassName='sr-only'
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
        {/* 한 줄 높이를 미리 비워 둔다. 글이 생길 때 적던 입력칸이 밀리지 않는다. */}
        <p role='status' className='min-h-lh text-label'>
          {isSent ? '미리 보기라 실제로 추가되지는 않아요' : null}
        </p>
      </form.FormFrame>
    </form.AppForm>
  );
}
