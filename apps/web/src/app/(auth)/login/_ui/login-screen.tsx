/**
 * @module 책임: Google 로그인 시작과, 개발 모드에서만 그 아래에 열리는 이메일 로그인 폼을 담은 진입 화면과 그
 * 실패·미설정 상태를 렌더한다.
 */
'use client';

import { useState } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { LoadingButton } from '@/shared/ui/loading-button';
import { signInWithGoogle } from '@/shell/auth/auth-client';

import { EmailLoginForm } from './email-login-form';

interface LoginScreenProps {
  /** 서버가 이미 같은 앱 상대 경로로 좁힌 값이다. 화면은 이 값을 그대로 provider에 넘긴다. */
  readonly returnPath: string;
  /** 인증 의존성이 없는 배포는 "로그인하지 않음"과 다른 사실이라 버튼을 눌러도 되는 상태가 아니다. */
  readonly authUnavailable: boolean;
  /** 로그인 뒤 돌아갈 화면이 정해져 있으면 그 사실만 문장으로 알린다. */
  readonly hasReturnScreen: boolean;
  /**
   * RSC가 runtime 환경으로 판정한 값이다. 화면은 이 값을 다시 계산하지 않는다. 브라우저에서 환경을 읽으면
   * 판정 자리가 둘이 되고 bundle에 운영 값이 실린다. 이 폼은 안내일 뿐 권위는 서버 provider 조립이다.
   */
  readonly devLoginEnabled: boolean;
  /** 로컬 dev에서 시드 계정으로 폼을 스스로 제출한다(EAT-284). */
  readonly devAutoLogin?: boolean;
}

export function LoginScreen({
  returnPath,
  authUnavailable,
  hasReturnScreen,
  devLoginEnabled,
  devAutoLogin = false
}: LoginScreenProps) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function start() {
    setPending(true);
    setFailed(false);
    try {
      await signInWithGoogle(returnPath);
    } catch {
      // provider로 넘어가지 못했다는 사실만 말한다. 원인 문자열에는 요청 식별자와 토큰이 섞일 수 있다.
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <div
      data-slot='login-screen'
      role='region'
      aria-labelledby='login-title'
      className='mx-auto grid w-full max-w-md gap-4 px-3 py-10 sm:px-4'
    >
      <Card>
        <CardHeader>
          {/* 랜딩의 `시작하기`도 이 화면으로 온다. 가입과 로그인이 같은 단추라 처음 온 사장님이 가입 자리를 찾다 멈추지 않게 둘을 함께 부른다(#1065 B8). */}
          <CardTitle id='login-title' className='text-xl'>로그인 · 가입</CardTitle>
          <CardDescription>
            {hasReturnScreen ? '로그인하면 보던 화면으로 돌아가요.' : '처음이어도 Google 계정으로 바로 시작해요.'}
          </CardDescription>
        </CardHeader>
        <CardContent className='grid gap-3'>
          {authUnavailable ? (
            <Alert variant='destructive'>
              <AlertTitle>지금은 로그인할 수 없어요</AlertTitle>
            </Alert>
          ) : null}
          {failed ? (
            <Alert variant='destructive'>
              <AlertTitle>Google로 넘어가지 못했어요</AlertTitle>
            </Alert>
          ) : null}
          <LoadingButton
            loading={pending}
            loadingLabel='Google로 이동 중…'
            disabled={authUnavailable}
            onClick={() => void start()}
          >
            Google로 로그인
          </LoadingButton>
          {devLoginEnabled ? <EmailLoginForm returnPath={returnPath} disabled={authUnavailable} autoSubmit={devAutoLogin} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}
