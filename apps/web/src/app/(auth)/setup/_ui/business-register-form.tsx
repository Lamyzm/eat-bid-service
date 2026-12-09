/**
 * @module 책임: 사업자등록번호와 선택 입력 전화번호를 받아 `등록` 한 번에 사업장 등록과 전화번호 저장을 차례로 보내고,
 * 두 명령의 검증·pending·실패 문구를 소유한다(#401·#417).
 */
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import {
  accountQueries,
  isRegisteredBusinessConflictError,
  putMyContactPhone,
  registerMyBusiness,
  type PrivateWorkspaceScope
} from '@/api/account';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { LoadingButton } from '@/shared/ui/loading-button';

import { contactPhoneChange, type ContactPhoneChange } from '../_utils/contact-phone-input';
import { checkBusinessNumberInput } from '../_model/registered-business-view';

interface BusinessRegisterFormProps {
  readonly scope: PrivateWorkspaceScope;
  /** owner만 등록할 수 있다. 서버가 최종 판정하므로 화면은 이유를 말할 뿐 판정을 대신하지 않는다. */
  readonly canWrite: boolean;
}

/** 등록과 전화번호 저장 중 어디서 멈췄는지 가른다. 사업장은 등록됐는데 번호만 못 남긴 경우를 같은 글로 덮지 않는다. */
class ContactPhoneSaveError extends Error {}

const PHONE_INVALID_TEXT = '전화번호를 010-1234-5678처럼 적어 주세요.';
const PHONE_FAILED_TEXT = '전화번호를 저장하지 못했어요';

function failureText(error: unknown): string {
  if (error instanceof ContactPhoneSaveError) return PHONE_FAILED_TEXT;
  if (isRegisteredBusinessConflictError(error)) {
    return '이미 등록된 사업자이거나 등록 가능한 수를 넘었습니다.';
  }
  return '등록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
}

interface Submission {
  readonly businessNumber: string | null;
  readonly phone: ContactPhoneChange;
}

export function BusinessRegisterForm({ scope, canWrite }: BusinessRegisterFormProps) {
  const client = useQueryClient();
  const inputId = useId();
  const phoneId = useId();
  const messageId = useId();
  const phoneMessageId = useId();
  const [value, setValue] = useState('');
  // 적기 전에는 저장된 번호를 보인다. 한 번 고치면 그 글이 칸의 값이다.
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [formatMessage, setFormatMessage] = useState<string | null>(null);
  const [phoneMessage, setPhoneMessage] = useState<string | null>(null);

  const savedPhone = useQuery(accountQueries.contactPhone(scope));
  const saved = savedPhone.data?.phoneNumber ?? null;
  const phoneText = phoneDraft ?? saved ?? '';

  const register = useMutation({
    mutationFn: async ({ businessNumber, phone }: Submission) => {
      if (businessNumber !== null) await registerMyBusiness({ businessNumber });
      if (phone.kind !== 'save') return;
      try {
        await putMyContactPhone({ phoneNumber: phone.phoneNumber });
      } catch (error) {
        throw new ContactPhoneSaveError('전화번호 저장 실패', { cause: error });
      }
    },
    onSuccess: () => {
      setValue('');
      setPhoneDraft(null);
      setFormatMessage(null);
    },
    onSettled: (_data, error) => {
      // 전화번호만 실패해도 사업장은 이미 등록됐을 수 있어 두 조회를 함께 새로 읽는다.
      if (error instanceof ContactPhoneSaveError) setValue('');
      return Promise.all([
        client.invalidateQueries({ queryKey: accountQueries.businesses(scope).queryKey }),
        client.invalidateQueries({ queryKey: accountQueries.contactPhone(scope).queryKey })
      ]);
    }
  });

  const phone = contactPhoneChange(phoneText, saved);
  const hasBusinessNumber = value.trim() !== '';

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // pending 중 재제출을 막는다. 같은 번호의 두 번째 등록은 서버에서 409가 되지만 그 전에 화면이 멈춘다.
    if (register.isPending) return;
    const checked = hasBusinessNumber ? checkBusinessNumberInput(value) : null;
    const businessInvalid = checked !== null && !checked.ok;
    setFormatMessage(checked !== null && !checked.ok ? checked.message : null);
    setPhoneMessage(phone.kind === 'invalid' ? PHONE_INVALID_TEXT : null);
    if (businessInvalid) {
      document.getElementById(inputId)?.focus();
      return;
    }
    if (phone.kind === 'invalid') {
      document.getElementById(phoneId)?.focus();
      return;
    }
    register.mutate({ businessNumber: checked?.ok ? checked.businessNumber : null, phone });
  }

  const message = formatMessage ?? (register.isError ? failureText(register.error) : null);
  const canSubmit = canWrite && (hasBusinessNumber || phone.kind !== 'unchanged');

  return (
    <form onSubmit={submit} className='grid gap-3' noValidate>
      <div className='grid gap-2'>
        <Label htmlFor={inputId}>사업자등록번호</Label>
        <Input
          id={inputId}
          value={value}
          inputMode='numeric'
          autoComplete='off'
          placeholder='숫자 열 자리 또는 123-45-67890'
          className='max-w-60 font-mono'
          disabled={!canWrite}
          aria-describedby={formatMessage === null ? undefined : messageId}
          aria-invalid={formatMessage === null ? undefined : true}
          onChange={(event) => setValue(event.target.value)}
        />
      </div>
      <div className='grid gap-2'>
        <Label htmlFor={phoneId}>전화번호 (선택)</Label>
        <Input
          id={phoneId}
          value={phoneText}
          type='tel'
          inputMode='tel'
          autoComplete='tel'
          maxLength={24}
          placeholder='010-0000-0000'
          className='max-w-60 tabular-nums'
          disabled={!canWrite}
          aria-describedby={phoneMessage === null ? undefined : phoneMessageId}
          aria-invalid={phoneMessage === null ? undefined : true}
          onChange={(event) => {
            setPhoneDraft(event.target.value);
            setPhoneMessage(null);
          }}
        />
        {phoneMessage === null ? null : (
          <p id={phoneMessageId} className='text-sm text-destructive'>
            {phoneMessage}
          </p>
        )}
      </div>
      <div>
        <LoadingButton
          type='submit'
          loading={register.isPending}
          loadingLabel='등록 중…'
          disabled={!canSubmit}
        >
          등록
        </LoadingButton>
      </div>
      <p id={messageId} role='alert' className='text-sm text-destructive empty:hidden'>
        {message}
      </p>
      <p className='text-xs text-muted-foreground'>
        아직 공고 기록에 없는 번호도 등록할 수 있습니다.
      </p>
    </form>
  );
}
