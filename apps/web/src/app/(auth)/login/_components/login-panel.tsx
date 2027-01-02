/**
 * @module 책임: 로그인 칸 하나 — 제목·설명이나 실패를 말하는 자리·Google 단추·확장 설치로 가는 단추 — 와 그 상태(기다림, 실패, 로그인할 수 없음, 앱 안의 브라우저)를 소유한다. 첫 HTML에 서 있고
 * 화면이 살아나면(hydration) 서버의 답을 기다리지 않고 눌린다. 답(`LoginAnswer`)은 뒤에 와서 같은 칸의 글과 상태만 바꾼다.
 */
'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Spinner } from '@/shared/ui/spinner';
import { signInWithGoogle } from '@/shell/auth/auth-client';
import { GoogleMark } from '@/shell/auth/google-mark';
import { loginRoute, RETURN_PATH_PARAMETER } from '@/shell/auth/return-path';

import { OpenOutside } from '../_in-app/components/open-outside';
import {
  IN_APP_BLOCKED,
  inAppExit,
  openInSentence,
  type InAppExit
} from '../_in-app/utils/in-app-browser';
import './login-panel.css';

const SIGN_IN = 'Google로 로그인';
const LEAVING = 'Google로 이동 중…';

/**
 * 이 칸에서 누른 일이 어디까지 갔는지다. 서버가 알아낸 것은 여기 섞지 않고 따로 둔다 — 답이 풀리면 단추도 저절로 풀린다. 앱 안의 브라우저라 Google로
 * 보내지 않았으면 나갈 길을 든다.
 */
type Press = 'idle' | 'leaving' | 'failed' | InAppExit;

interface ServerAnswer {
  readonly unavailable: boolean;
  readonly failed: boolean;
}

const NO_ANSWER: ServerAnswer = { unavailable: false, failed: false };

/**
 * 답은 Suspense 안에서 뒤늦게 오고 단추는 그 밖에 있다. 단추를 안에 두면 답이 올 때 새 단추로 바뀌어, 그사이 누른 것과 초점을 잃는다. 서버가 그린 자식이 함수를
 * 받을 수 없어 context로 알린다.
 */
const AnswerContext = createContext<((answer: ServerAnswer) => void) | null>(null);

interface LoginAnswerProps {
  /** 인증 의존성이 없는 배포는 "로그인하지 않음"과 다른 사실이라 버튼을 눌러도 되는 상태가 아니다. */
  readonly authUnavailable?: boolean;
  /** 로그인 뒤 돌아갈 화면이 정해져 있으면 그 사실만 문장으로 알린다. */
  readonly hasReturnScreen?: boolean;
  /** Google에 다녀왔지만 로그인되지 않은 채 돌아왔는지다. 사용자가 스스로 취소한 것은 실패가 아니다. */
  readonly returnedWithFailure?: boolean;
}

/** 서버가 알아낸 것을 설명 자리에 쓰고 단추에 알린다. 답이 오기 전에는 아무것도 모르는 기본 모습이 같은 자리를 채운다. */
export function LoginAnswer({
  authUnavailable = false,
  hasReturnScreen = false,
  returnedWithFailure = false
}: LoginAnswerProps) {
  const announce = useContext(AnswerContext);
  if (announce === null) throw new Error('LoginAnswer는 LoginPanel 안에서만 쓴다.');
  useEffect(() => {
    announce({ unavailable: authUnavailable, failed: returnedWithFailure });
    // 다른 화면에 다녀와도 이 칸은 남아 있다. 떠날 때 거두지 않으면 앞 주소의 실패와 꺼진 단추가 다음에도 보인다.
    return () => announce(NO_ANSWER);
  }, [announce, authUnavailable, returnedWithFailure]);

  if (authUnavailable) return '지금은 로그인할 수 없어요.';
  return hasReturnScreen ? '로그인하면 보던 화면으로 돌아가요.' : '가입도 Google 계정으로 해요.';
}

export function LoginPanel({ children }: { readonly children: ReactNode }) {
  const [press, setPress] = useState<Press>('idle');
  const [answer, setAnswer] = useState(NO_ANSWER);
  const exitNext = useRef<HTMLElement>(null);
  const { unavailable } = answer;
  const leaving = press === 'leaving';
  // 이미 누르고 떠나는 사람에게 앞서 일어난 실패를 말하지 않는다. 로그인할 수 없는 동안에는 다시 누르라고 하지 않는다.
  const exit = !unavailable && typeof press === 'object' ? press : null;
  const failed = !unavailable && !leaving && exit === null && (press === 'failed' || answer.failed);

  // Google 화면에서 뒤로 가기를 누르면 브라우저가 떠날 때의 이 화면을 되살린다. 그대로 두면 `이동 중…`에 멈춰 다시 누를 수 없다.
  useEffect(() => {
    const revive = (event: PageTransitionEvent) => {
      if (event.persisted) setPress((before) => (before === 'leaving' ? 'idle' : before));
    };
    window.addEventListener('pageshow', revive);
    return () => {
      window.removeEventListener('pageshow', revive);
      // 도움말에 다녀온 사람에게 앞서 누른 일의 실패를 다시 말하지 않는다.
      setPress('idle');
    };
  }, []);

  async function start() {
    // 돌아갈 곳은 누르는 순간 주소에서 읽는다. 서버의 답을 기다리지 않아도 되고, 같은 앱의 경로인지는 받는 쪽이 판정한다.
    const returnPath = new URLSearchParams(window.location.search).get(RETURN_PATH_PARAMETER);
    const address = new URL(loginRoute(returnPath), window.location.origin).href;
    const found = inAppExit(navigator.userAgent, address);
    if (found !== null) {
      // 바깥이 열렸는지는 알 수 없다. 안내를 먼저 세워 두면 열리지 않아도 막다른 길이 되지 않고, 누를 때만 부르므로 되풀이해서 넘기지 않는다.
      setPress(found);
      if (found.opens !== null) window.location.assign(found.opens);
      // 안내를 두고 다시 눌렀으면 화면에서 바뀌는 것이 없다. 할 수 있는 다음 일로 데려간다.
      else exitNext.current?.focus();
      return;
    }
    setPress('leaving');
    try {
      await signInWithGoogle(returnPath);
    } catch {
      // provider로 넘어가지 못했다는 사실만 말한다. 원인 문자열에는 요청 식별자와 토큰이 섞일 수 있다.
      setPress('failed');
    }
  }

  return (
    <div data-slot='login-panel'>
      {/* 랜딩의 `이용 신청하기`도 이 화면으로 온다. 가입과 로그인이 같은 단추라 처음 온 사장님이 가입 자리를 찾다 멈추지 않게 둘을 함께 부른다(#1065 B8). */}
      <h1 className='login-title'>로그인 · 가입</h1>
      <p className='login-lead'>
        {/* 서버의 답은 늦게 올 수 있어, 자리를 넘기는 동안에도 지우지 않고 숨긴다. */}
        <span hidden={exit !== null || failed}>
          <AnswerContext value={setAnswer}>{children}</AnswerContext>
        </span>
        {exit === null ? null : IN_APP_BLOCKED}
        {/* 다시 누를 단추 바로 위다. 단추 아래에 두면 `확장 설치`를 다시 누르라는 말로 읽힌다. */}
        <span role='alert' className='login-fail'>
          {failed ? '로그인하지 못했어요. 다시 눌러 주세요.' : null}
        </span>
      </p>
      <Button
        type='button'
        disabled={unavailable || leaving}
        focusableWhenDisabled
        aria-busy={leaving || undefined}
        className={cn('login-go', unavailable && 'login-go-off')}
        onClick={() => void start()}
      >
        <span className='login-go-icon'>{leaving ? <Spinner aria-hidden /> : <GoogleMark />}</span>
        {leaving ? LEAVING : SIGN_IN}
      </Button>
      {exit === null ? null : (
        <OpenOutside
          exit={exit}
          nextRef={(element) => {
            exitNext.current = element;
          }}
        />
      )}
      {/* 확장이 중심 기능이라 로그인하지 않아도 설치할 수 있게 같은 칸에 둔다(#1630). */}
      <Link
        href='/help/install'
        className={cn(buttonVariants({ variant: 'neutral' }), 'login-second')}
      >
        <Icons.puzzle aria-hidden />
        확장 설치
      </Link>
      <span role='status' className='sr-only'>
        {leaving ? LEAVING : ''}
        {exit === null ? '' : `${IN_APP_BLOCKED} ${openInSentence(exit)}`}
      </span>
    </div>
  );
}
