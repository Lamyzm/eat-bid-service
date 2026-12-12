/**
 * @module 책임: 이메일·비밀번호 칸을 TanStack Form 하나로 받고(ADR 0023, #868), 로그인 command 하나의 pending·실패 문구와 로컬 dev의 시드
 * 계정 자동 제출을 소유한다.
 */
'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Field, FieldLabel } from '@/shared/ui/field';
import { useAppForm } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';
import { signInWithEmail } from '@/shell/auth/auth-client';

import { DEV_LOGIN_ACCOUNT } from '../_model/dev-login';

interface EmailLoginFormProps {
  /** 서버가 이미 같은 앱 상대 경로로 좁힌 값이다. 화면은 이 값을 그대로 provider에 넘긴다. */
  readonly returnPath: string;
  /** 인증 의존성이 없는 배포에서는 Google 버튼과 같은 이유로 제출할 수 없다. */
  readonly disabled: boolean;
  /** 로컬 dev에서 시드 계정으로 한 번 스스로 제출한다. 실패하면 폼과 실패 문구가 그대로 남는다. */
  readonly autoSubmit?: boolean;
}

type Failure = 'none' | 'invalid-credentials' | 'failed';

function failureText(failure: Failure): string | null {
  switch (failure) {
    case 'none':
      return null;
    case 'invalid-credentials':
      return '이메일 또는 비밀번호를 확인해 주세요.';
    case 'failed':
      return '로그인하지 못했어요.';
  }
}

export function EmailLoginForm({ returnPath, disabled, autoSubmit = false }: EmailLoginFormProps) {
  const emailId = useId();
  const passwordId = useId();
  const messageId = useId();
  // 칸 값은 폼이 소유한다. pending은 제출이 끝난 뒤에도(성공해 브라우저가 옮겨 가는 동안) 이어져야 해서 폼의 제출 중과 따로 둔다.
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure>('none');

  const form = useAppForm({
    defaultValues: { email: '', password: '' },
    onSubmit: async ({ value }) => {
      // pending 중 재제출을 막는다. 처리 중 단추는 초점을 받도록 남아 있어 Enter 제출이 여기까지 온다.
      // 성공 뒤에는 provider가 복귀 경로로 브라우저를 옮기므로 pending을 유지한다.
      if (pending) return;
      setPending(true);
      setFailure('none');
      try {
        const outcome = await signInWithEmail({ ...value, returnPath });
        if (outcome === 'invalid-credentials') {
          setFailure('invalid-credentials');
          setPending(false);
        }
      } catch {
        // 원인 문자열에는 요청 식별자가 섞일 수 있어 실패했다는 사실만 말한다.
        setFailure('failed');
        setPending(false);
      }
    }
  });

  // 자동 제출은 화면이 붙은 뒤 한 번뿐이다. 실패한 뒤 다시 제출하면 같은 실패를 되풀이하며 문구가 깜박인다.
  // 시드 값을 칸에 채운 뒤 사람이 누른 것과 같은 제출 길(handleSubmit)을 탄다.
  const autoSubmitted = useRef(false);
  useEffect(() => {
    if (!autoSubmit || disabled || autoSubmitted.current) return;
    autoSubmitted.current = true;
    form.setFieldValue('email', DEV_LOGIN_ACCOUNT.email);
    form.setFieldValue('password', DEV_LOGIN_ACCOUNT.password);
    void form.handleSubmit();
  }, [autoSubmit, disabled, form]);

  const message = failureText(failure);
  // 실패 글은 두 칸 모두의 설명이다. 어느 칸을 고쳐야 할지 provider가 말해 주지 않는다.
  const describedBy = message === null ? undefined : messageId;

  return (
    <form.AppForm>
      <form.FormFrame aria-label='이메일 로그인' className='grid gap-3'>
        <form.AppField name='email'>
          {(field) => (
            <Field>
              <FieldLabel htmlFor={emailId}>이메일</FieldLabel>
              <Input
                id={emailId}
                name={field.name}
                type='email'
                autoComplete='email'
                value={field.state.value}
                disabled={disabled}
                aria-describedby={describedBy}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.AppField>
        <form.AppField name='password'>
          {(field) => (
            <Field>
              <FieldLabel htmlFor={passwordId}>비밀번호</FieldLabel>
              <Input
                id={passwordId}
                name={field.name}
                type='password'
                autoComplete='current-password'
                value={field.state.value}
                disabled={disabled}
                aria-describedby={describedBy}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.AppField>
        <p
          id={messageId}
          role={message === null ? undefined : 'alert'}
          className='text-sm text-destructive'
        >
          {message}
        </p>
        <form.Subscribe
          selector={(state) => state.values.email.trim() === '' || state.values.password === ''}
        >
          {(empty) => (
            <form.SubmitButton
              variant='outline'
              loading={pending}
              loadingLabel='로그인 중…'
              disabled={disabled || empty}
            >
              이메일로 로그인
            </form.SubmitButton>
          )}
        </form.Subscribe>
      </form.FormFrame>
    </form.AppForm>
  );
}
