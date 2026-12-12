/**
 * @module 책임: 사업자등록번호와 선택 입력 전화번호 두 칸을 TanStack Form 하나로 받아(ADR 0023, #868) `등록` 한 번에 사업장 등록과
 * 전화번호 저장을 차례로 보내고, 두 칸의 검증 글과 두 명령의 pending·실패 문구를 소유한다(#401·#417).
 */
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';

import {
  accountQueries,
  isRegisteredBusinessConflictError,
  putMyContactPhone,
  registerMyBusiness,
  type PrivateWorkspaceScope
} from '@/api/account';
import { Field, FieldLabel } from '@/shared/ui/field';
import { fieldMessages, useAppForm } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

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
    return '이미 등록된 사업장이거나 등록할 수 있는 수를 넘었어요.';
  }
  return '등록하지 못했어요. 다시 시도해 주세요.';
}

interface Submission {
  readonly businessNumber: string | null;
  readonly phone: ContactPhoneChange;
}

interface RegisterValues {
  readonly businessNumber: string;
  /**
   * null은 "아직 고치지 않음"이다. 그동안 칸은 저장된 번호를 보인다. 저장 번호 조회가 늦게 와도 사용자가 고치기 전까지는 그 값이
   * 칸에 나타나야 하므로, 처음 값을 조회 결과로 한 번 박아 두지 않는다.
   */
  readonly phone: string | null;
}

const EMPTY: RegisterValues = { businessNumber: '', phone: null };

/** 꼴 판정은 계약 Zod를 쓰는 순수 함수가 정한다. 사업자등록번호는 비우면 등록하지 않는 선택 칸이다. */
function checkBusiness(text: string) {
  return text.trim() === '' ? null : checkBusinessNumberInput(text);
}

export function BusinessRegisterForm({ scope, canWrite }: BusinessRegisterFormProps) {
  const client = useQueryClient();
  const inputId = useId();
  const phoneId = useId();
  const messageId = useId();
  const phoneMessageId = useId();

  const savedPhone = useQuery(accountQueries.contactPhone(scope));
  const saved = savedPhone.data?.phoneNumber ?? null;
  const phoneText = (phone: string | null) => phone ?? saved ?? '';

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
    onSuccess: () => form.reset(),
    onSettled: (_data, error) => {
      // 전화번호만 실패해도 사업장은 이미 등록됐을 수 있어 두 조회를 함께 새로 읽는다.
      if (error instanceof ContactPhoneSaveError) form.resetField('businessNumber');
      return Promise.all([
        client.invalidateQueries({ queryKey: accountQueries.businesses(scope).queryKey }),
        client.invalidateQueries({ queryKey: accountQueries.contactPhone(scope).queryKey })
      ]);
    }
  });

  const phoneChange = (phone: string | null) => contactPhoneChange(phoneText(phone), saved);

  // 검증은 칸 단위로 둔다. 폼 단위 오류는 어느 칸을 고쳐도 함께 지워져, 전화번호만 고쳤는데 번호 오류 글까지 사라진다.
  // 두 칸에 onBlur(handleBlur)를 잇지 않는다. 칸을 떠나는 것만으로 제출 오류가 지워지면, 첫 틀린 칸에서 다음 틀린 칸으로
  // 옮겨 가는 순간 고치지 않은 칸의 글이 사라진다. 오류 글은 그 칸을 고칠 때만 지운다.
  const form = useAppForm({
    defaultValues: EMPTY,
    onSubmit: ({ value }) => {
      // pending 중 재제출을 막는다. 같은 번호의 두 번째 등록은 서버에서 409가 되지만 그 전에 화면이 멈춘다.
      if (register.isPending) return;
      const business = checkBusiness(value.businessNumber);
      register.mutate({
        businessNumber: business?.ok ? business.businessNumber : null,
        phone: phoneChange(value.phone)
      });
    }
  });

  return (
    <form.AppForm>
      <form.FormFrame className='grid max-w-80 gap-3'>
        <form.AppField
          name='businessNumber'
          validators={{
            onSubmit: ({ value }) => {
              const business = checkBusiness(value);
              return business !== null && !business.ok ? business.message : undefined;
            }
          }}
        >
          {(field) => {
            const invalid = fieldMessages(field.state.meta.errors).length > 0;
            return (
              <Field>
                <FieldLabel htmlFor={inputId}>사업자등록번호</FieldLabel>
                <Input
                  id={inputId}
                  name={field.name}
                  value={field.state.value}
                  inputMode='numeric'
                  autoComplete='off'
                  placeholder='숫자 열 자리 또는 123-45-67890'
                  className='font-mono'
                  disabled={!canWrite}
                  // 이 칸의 꼴 오류는 폼 아래 공용 알림 줄에 뜬다(등록 실패와 같은 자리).
                  aria-describedby={invalid ? messageId : undefined}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            );
          }}
        </form.AppField>
        <form.AppField
          name='phone'
          validators={{
            onSubmit: ({ value }) =>
              phoneChange(value).kind === 'invalid' ? PHONE_INVALID_TEXT : undefined
          }}
        >
          {(field) => {
            const messages = fieldMessages(field.state.meta.errors);
            const invalid = messages.length > 0;
            return (
              <Field>
                <FieldLabel htmlFor={phoneId}>전화번호 (선택)</FieldLabel>
                <Input
                  id={phoneId}
                  name={field.name}
                  value={phoneText(field.state.value)}
                  type='tel'
                  inputMode='tel'
                  autoComplete='tel'
                  maxLength={24}
                  placeholder='010-0000-0000'
                  className='tabular-nums'
                  disabled={!canWrite}
                  aria-describedby={invalid ? phoneMessageId : undefined}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                {invalid ? (
                  <p id={phoneMessageId} className='text-sm text-destructive'>
                    {messages[0]?.message}
                  </p>
                ) : null}
              </Field>
            );
          }}
        </form.AppField>
        <form.Subscribe selector={(state) => state.fieldMeta.businessNumber?.errors ?? []}>
          {(errors) => (
            <p id={messageId} role='alert' className='text-sm text-destructive empty:hidden'>
              {fieldMessages(errors)[0]?.message ??
                (register.isError ? failureText(register.error) : null)}
            </p>
          )}
        </form.Subscribe>
        <form.Subscribe
          selector={(state) =>
            state.values.businessNumber.trim() !== '' ||
            phoneChange(state.values.phone).kind !== 'unchanged'
          }
        >
          {(hasWork) => (
            <form.SubmitButton
              className='mt-1 w-full'
              loading={register.isPending}
              loadingLabel='등록 중…'
              disabled={!canWrite || !hasWork}
            >
              등록
            </form.SubmitButton>
          )}
        </form.Subscribe>
      </form.FormFrame>
    </form.AppForm>
  );
}
