/**
 * @module 책임: 사업장 판 머리의 `사업장 추가` 칸 — 사업자등록번호 칸과 `사업장 추가` 단추를 한 줄에, 등록 실패 글과 방금 등록한 번호를 말하는
 * 알림 줄을 그 아래에 그린다(ADR 0023, #401·#868·#1065, 와이어 내 계정 A안 #317).
 */
'use client';

import Link from 'next/link';

import type { PrivateWorkspaceScope } from '@/api/account';
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

import { useBusinessRegisterForm } from '../hooks/use-business-register-form';
import { businessNumberError, registerFailureText } from '../utils/business-register';

interface BusinessRegisterFormProps {
  readonly scope: PrivateWorkspaceScope;
  /** owner만 등록할 수 있다. 서버가 최종 판정하므로 화면은 이유를 말할 뿐 판정을 대신하지 않는다. */
  readonly canWrite: boolean;
  /** 사업장이 아직 없으면 이 단추가 지금 할 일이라 파란 주 단추다. 있으면 보조 단추로 물러나 준비 순서의 다음 행동에 자리를 넘긴다. */
  readonly primary: boolean;
  /** 이용권이 아직 없는 계정이면 등록이 곧 이용 신청이다. 알림 줄에서 신청이 어디까지 왔는지 볼 수 있게 한다. */
  readonly awaitingPass: boolean;
}

export function BusinessRegisterForm({
  scope,
  canWrite,
  primary,
  awaitingPass
}: BusinessRegisterFormProps) {
  const { form, register, registered } = useBusinessRegisterForm({ scope });

  return (
    <div data-slot='business-add' className='grid gap-1'>
      {canWrite ? null : (
        <p className='text-label text-ink-3'>사업장 추가는 관리자만 할 수 있어요.</p>
      )}
      <form.AppForm>
        <form.FormFrame blocked={register.isPending} className='grid gap-1'>
          {/* 칸과 단추를 한 줄에 둔다. 칸 이름은 단추 말(`사업장 추가`)과 칸 안 예시가 보이는 말을 대신하므로 낭독기에만 남긴다. */}
          <div className='flex flex-wrap items-start gap-2 *:first:min-w-56 *:first:flex-1'>
            <form.AppField
              name='businessNumber'
              validators={{ onSubmit: ({ value }) => businessNumberError(value) }}
            >
              {(field) => (
                <field.TextField
                  label='사업자등록번호'
                  labelClassName='sr-only'
                  inputMode='numeric'
                  autoComplete='off'
                  placeholder='사업자등록번호 123-45-67890'
                  className='font-mono'
                  disabled={!canWrite}
                />
              )}
            </form.AppField>
            <form.Subscribe selector={(state) => state.values.businessNumber.trim() !== ''}>
              {(filled) => (
                <form.SubmitButton
                  variant={primary ? 'default' : 'neutral'}
                  size='default'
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
            {registered === null ? null : (
              <>
                {`${businessNumberDisplay(registered)} 사업장을 등록했어요`}
                {awaitingPass ? (
                  <Link
                    href='/login/received'
                    className='ms-2 inline-block underline underline-offset-4'
                  >
                    신청 상태 보기
                  </Link>
                ) : null}
              </>
            )}
          </p>
        </form.FormFrame>
      </form.AppForm>
    </div>
  );
}
