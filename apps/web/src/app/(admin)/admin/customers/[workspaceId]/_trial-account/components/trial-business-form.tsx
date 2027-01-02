/**
 * @module 책임: 체험 계정의 사업장 제목 아래에 사업자등록번호를 적어 사업장을 추가하는 한 줄 폼을 그린다. 고객의 번호는 고객이 직접 넣으므로 고객 계정의
 * 화면에는 놓지 않는다(ADR 0159 결정 7).
 */
'use client';

import {
  businessNumberError,
  typedBusinessNumber
} from '@/entities/business/utils/business-number-field';

import { useTrialBusinessForm } from '../hooks/use-trial-business-form';
import { addedText } from '../utils/present-added';

export function TrialBusinessForm({ workspaceId }: { readonly workspaceId: string }) {
  const { form, add, fieldRef } = useTrialBusinessForm(workspaceId);
  const { done, failure } = addedText(add);
  return (
    <form.AppForm>
      <form.FormFrame blocked={add.isPending} aria-label='사업장 추가' className='grid gap-1.5'>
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
              ref={fieldRef}
              label='사업자등록번호'
              fieldClassName='peer gap-1.5'
              inputMode='numeric'
              autoComplete='off'
              placeholder='숫자 10자리'
              className='h-10 w-44 text-body tabular-nums'
              actions={
                <form.SubmitButton size='sm' loading={add.isPending} loadingLabel='추가하는 중…'>
                  사업장 추가
                </form.SubmitButton>
              }
            />
          )}
        </form.AppField>
        {/* 한 줄 높이를 미리 비워 두고, 칸의 오류 글이 뜨면 그 자리를 내준다. 어느 글이 생겨도 아래 사업장 칸이 밀리지 않는다. */}
        <div className='min-h-lh text-label peer-data-[invalid=true]:hidden'>
          <p role='status' className='text-ink-2 tabular-nums'>
            {done}
          </p>
          <p role='alert' className='font-semibold text-danger'>
            {failure}
          </p>
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
