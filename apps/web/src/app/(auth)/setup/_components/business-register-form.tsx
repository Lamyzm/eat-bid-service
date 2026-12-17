/**
 * @module 책임: 내 계정 `사업장 추가` 판 — 사업자등록번호 칸과 `사업장 추가` 단추, 등록 실패 글과 방금 등록한 번호를 말하는 알림 줄을 그린다
 * (ADR 0023, #401·#868·#1065).
 */
'use client';

import type { PrivateWorkspaceScope } from '@/api/account';
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

import { useBusinessRegisterForm } from '../_hooks/use-business-register-form';
import { businessNumberError, registerFailureText } from '../_utils/business-register';

interface BusinessRegisterFormProps {
  readonly scope: PrivateWorkspaceScope;
  /** owner만 등록할 수 있다. 서버가 최종 판정하므로 화면은 이유를 말할 뿐 판정을 대신하지 않는다. */
  readonly canWrite: boolean;
  /** 사업장이 아직 없으면 이 단추가 지금 할 일이라 파란 주 단추다. 있으면 보조 단추로 물러나 준비 순서의 다음 행동에 자리를 넘긴다. */
  readonly primary: boolean;
}

export function BusinessRegisterForm({ scope, canWrite, primary }: BusinessRegisterFormProps) {
  const { form, register, registered } = useBusinessRegisterForm({ scope });

  return (
    <section aria-labelledby='business-add-title' className='grid gap-3 rounded-panel bg-panel p-5'>
      <h2 id='business-add-title' className='text-body font-bold'>
        사업장 추가
      </h2>
      {canWrite ? null : (
        <p className='text-label text-ink-3'>사업장 추가는 관리자만 할 수 있어요.</p>
      )}
      <form.AppForm>
        <form.FormFrame blocked={register.isPending} className='grid gap-3'>
          {/* 사업장 자리에 설 때(사업장 0곳)는 판이 넓어 칸과 단추를 한 줄에 둔다 — 세로로 쌓으면 판 오른쪽 절반이 빈다. 곁 열에서는 쌓는다. */}
          <div
            className={
              primary
                ? 'flex flex-wrap items-end gap-3 *:first:min-w-64 *:first:flex-1'
                : 'grid gap-3'
            }
          >
            <form.AppField
              name='businessNumber'
              validators={{ onSubmit: ({ value }) => businessNumberError(value) }}
            >
              {(field) => (
                <field.TextField
                  label='사업자등록번호'
                  inputMode='numeric'
                  autoComplete='off'
                  placeholder='123-45-67890'
                  className='font-mono'
                  disabled={!canWrite}
                />
              )}
            </form.AppField>
            <form.Subscribe selector={(state) => state.values.businessNumber.trim() !== ''}>
              {(filled) => (
                <form.SubmitButton
                  variant={primary ? 'default' : 'neutral'}
                  className={primary ? undefined : 'w-full'}
                  loading={register.isPending}
                  loadingLabel='추가하는 중…'
                  disabled={!canWrite || !filled}
                >
                  사업장 추가
                </form.SubmitButton>
              )}
            </form.Subscribe>
          </div>
          <p role='alert' className='text-label text-destructive empty:hidden'>
            {register.isError ? registerFailureText(register.error) : null}
          </p>
          {/* 알림 줄의 높이는 늘 잡아 둔다. 등록 뒤에 줄이 새로 생기면 아래 판이 밀린다(CLS 0). */}
          <p
            data-slot='register-notice'
            role='status'
            className='min-h-6 text-label font-semibold text-brand-strong'
          >
            {registered === null
              ? null
              : `${businessNumberDisplay(registered)} 사업장을 등록했어요`}
          </p>
        </form.FormFrame>
      </form.AppForm>
    </section>
  );
}
