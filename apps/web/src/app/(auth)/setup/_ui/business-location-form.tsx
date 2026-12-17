/**
 * @module 책임: 등록 사업자 하나의 사업장 주소 칸과 저장·주소 지우기 단추, 저장 실패 글을 그린다(ADR 0023, #868).
 */
'use client';

import { useId } from 'react';

import type { PrivateWorkspaceScope, RegisteredBusiness } from '@/api/account';
import { Button } from '@/shared/ui/button';

import { useBusinessLocationForm } from '../_hooks/use-business-location-form';

interface BusinessLocationFormProps {
  readonly business: RegisteredBusiness;
  readonly scope: PrivateWorkspaceScope;
  readonly canWrite: boolean;
}

export function BusinessLocationForm({ business, scope, canWrite }: BusinessLocationFormProps) {
  const failedId = useId();
  const { form, pending, failed, clear } = useBusinessLocationForm({ business, scope });

  return (
    <form.AppForm>
      <form.FormFrame blocked={pending} className='grid gap-2'>
        <form.AppField name='address'>
          {(field) => (
            <field.TextField
              label='사업장 주소 (선택)'
              description='주소는 직접 입력합니다.'
              autoComplete='off'
              placeholder='예: 서울특별시 중구 세종대로 110'
              className='min-w-0 flex-1'
              disabled={!canWrite}
              describedBy={failed ? failedId : undefined}
              actions={
                <>
                  {/* 주소는 선택 칸이다. 사업장마다 파란 주 단추를 두면 열 곳일 때 파란 단추가 열 개라 이 화면의 할 일(`등록`)이 묻힌다(#1065). */}
                  <form.SubmitButton
                    variant='outline'
                    loading={pending}
                    loadingLabel='저장 중…'
                    disabled={!canWrite}
                  >
                    저장
                  </form.SubmitButton>
                  {business.location !== null ? (
                    <Button
                      type='button'
                      variant='outline'
                      disabled={!canWrite || pending}
                      onClick={clear}
                    >
                      주소 지우기
                    </Button>
                  ) : null}
                </>
              }
            />
          )}
        </form.AppField>
        {/* 역할을 늘 두고 글만 바꾼다. 실패하는 순간 역할을 붙이면 낭독기가 그 글을 놓칠 수 있다. */}
        <p id={failedId} role='alert' className='text-sm text-destructive empty:hidden'>
          {failed ? '주소를 저장하지 못했습니다. 다시 시도해 주세요.' : null}
        </p>
      </form.FormFrame>
    </form.AppForm>
  );
}
