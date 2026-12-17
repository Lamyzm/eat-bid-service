/**
 * @module 책임: 설정 화면 등록 카드의 두 칸(사업자등록번호·선택 전화번호)과 `등록` 단추·등록 실패 글을 그리고, 저장된 전화번호 조회를
 * 등록 폼에 잇는다(ADR 0023, #401·#417·#868).
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { accountQueries, type PrivateWorkspaceScope } from '@/api/account';

import { useBusinessRegisterForm } from '../_hooks/use-business-register-form';
import {
  businessNumberError,
  contactPhoneError,
  hasRegisterWork,
  registerFailureText
} from '../_utils/business-register';

interface BusinessRegisterFormProps {
  readonly scope: PrivateWorkspaceScope;
  /** owner만 등록할 수 있다. 서버가 최종 판정하므로 화면은 이유를 말할 뿐 판정을 대신하지 않는다. */
  readonly canWrite: boolean;
}

export function BusinessRegisterForm({ scope, canWrite }: BusinessRegisterFormProps) {
  const savedPhone = useQuery(accountQueries.contactPhone(scope)).data?.phoneNumber ?? null;
  const { form, register } = useBusinessRegisterForm({
    scope,
    savedPhone
  });

  return (
    <form.AppForm>
      <form.FormFrame blocked={register.isPending} className='grid max-w-80 gap-3'>
        <form.AppField
          name='businessNumber'
          validators={{ onSubmit: ({ value }) => businessNumberError(value) }}
        >
          {(field) => (
            <field.TextField
              label='사업자등록번호'
              inputMode='numeric'
              autoComplete='off'
              placeholder='숫자 열 자리 또는 123-45-67890'
              className='font-mono'
              disabled={!canWrite}
            />
          )}
        </form.AppField>
        <form.AppField
          name='phone'
          validators={{ onSubmit: ({ value }) => contactPhoneError(value, savedPhone) }}
        >
          {(field) => (
            <field.TextField
              label='전화번호 (선택)'
              type='tel'
              inputMode='tel'
              autoComplete='tel'
              maxLength={24}
              placeholder='010-0000-0000'
              className='tabular-nums'
              disabled={!canWrite}
            />
          )}
        </form.AppField>
        {/* 등록·전화번호 저장의 실패 글이다. 칸의 꼴 오류는 그 칸 아래에 뜬다. 역할을 늘 두어야 낭독기가 바뀐 글을 놓치지 않는다. */}
        <p role='alert' className='text-sm text-destructive empty:hidden'>
          {register.isError ? registerFailureText(register.error) : null}
        </p>
        <form.Subscribe selector={(state) => hasRegisterWork(state.values, savedPhone)}>
          {(work) => (
            <form.SubmitButton
              className='mt-1 w-full'
              loading={register.isPending}
              loadingLabel='등록 중…'
              disabled={!canWrite || !work}
            >
              등록
            </form.SubmitButton>
          )}
        </form.Subscribe>
      </form.FormFrame>
    </form.AppForm>
  );
}
