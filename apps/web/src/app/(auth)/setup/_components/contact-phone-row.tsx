/**
 * @module 책임: 준비 순서 이용권 줄의 `연락받을 번호` 한 줄 — 저장된 번호(없으면 `없음`)와 `적기`·`바꾸기`, 눌렀을 때 펴지는 번호 칸(ADR 0023
 * 폼 틀)과 저장·취소, 저장 실패 글을 소유한다(PDR-0017 결정 5, onboarding spec §1.2, #1065). 운영자가 자리 확인 뒤 입금 안내와 개통 알림을
 * 이 번호로 건다.
 */
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { accountQueries, putMyContactPhone, type PrivateWorkspaceScope } from '@/api/account';
import { Button } from '@/shared/ui/button';
import { useAppForm } from '@/shared/ui/form';

import { contactPhoneError } from '../_utils/business-register';
import { contactPhoneChange } from '../_utils/contact-phone-input';

function PhoneForm({
  scope,
  savedPhone,
  onDone
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly savedPhone: string | null;
  readonly onDone: () => void;
}) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (phoneNumber: string | null) => putMyContactPhone({ phoneNumber }),
    onSuccess: onDone,
    onSettled: () =>
      client.invalidateQueries({ queryKey: accountQueries.contactPhone(scope).queryKey })
  });
  const form = useAppForm({
    defaultValues: { phone: savedPhone ?? '' },
    onSubmit: ({ value }) => {
      const change = contactPhoneChange(value.phone, savedPhone);
      if (change.kind === 'save') save.mutate(change.phoneNumber);
      else onDone();
    }
  });

  return (
    <form.AppForm>
      <form.FormFrame blocked={save.isPending} className='grid gap-2'>
        <form.AppField
          name='phone'
          validators={{ onSubmit: ({ value }) => contactPhoneError(value, savedPhone) }}
        >
          {(field) => (
            <field.TextField
              label='연락받을 번호'
              labelClassName='sr-only'
              type='tel'
              inputMode='tel'
              autoComplete='tel'
              maxLength={24}
              placeholder='010-0000-0000'
              className='w-full max-w-56 tabular-nums'
            />
          )}
        </form.AppField>
        {/* 곁 열이 좁아 단추를 칸 옆에 두면 판 밖으로 나간다. 칸 아래 한 줄에 둔다. */}
        <div className='flex gap-2'>
          <form.SubmitButton
            variant='neutral'
            size='sm'
            loading={save.isPending}
            loadingLabel='저장 중…'
          >
            저장
          </form.SubmitButton>
          <Button type='button' variant='ghost' size='sm' onClick={onDone}>
            취소
          </Button>
        </div>
        <p role='alert' className='text-label text-destructive empty:hidden'>
          {save.isError ? '번호를 저장하지 못했어요. 다시 시도해 주세요.' : null}
        </p>
      </form.FormFrame>
    </form.AppForm>
  );
}

export function ContactPhoneRow({
  scope,
  canWrite
}: {
  readonly scope: PrivateWorkspaceScope;
  /** owner만 바꿀 수 있다. 서버가 최종 판정하고 화면은 단추를 감출 뿐이다. */
  readonly canWrite: boolean;
}) {
  const saved = useQuery(accountQueries.contactPhone(scope));
  const savedPhone = saved.data?.phoneNumber ?? null;
  const [editing, setEditing] = useState(false);

  return (
    <div className='grid gap-2'>
      <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
        <span className='text-ink-3'>연락받을 번호</span>
        <span className='tabular-nums'>{saved.isPending ? '…' : (savedPhone ?? '없음')}</span>
        {canWrite && !editing && !saved.isPending ? (
          <Button type='button' variant='neutral' size='chip' onClick={() => setEditing(true)}>
            {savedPhone === null ? '번호 적기' : '번호 바꾸기'}
          </Button>
        ) : null}
      </div>
      {editing ? (
        <PhoneForm scope={scope} savedPhone={savedPhone} onDone={() => setEditing(false)} />
      ) : null}
    </div>
  );
}
