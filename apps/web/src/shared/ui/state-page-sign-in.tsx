/**
 * @module 책임: 세션이 끝났을 때 화면 전체를 `page.sign-in` 한 덩이로 바꾸는 부품을 소유한다. 말없이 로그인 화면으로 보내면 보던 화면이
 * 사라진 까닭을 모르므로, 같은 주소에 머문 채 할 일(`Google로 로그인`) 하나만 남긴다(web redesign 01 §1.3).
 */
'use client';

import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

import { stateActionLabel } from '@/shared/lib/state-action';

import { LoadingButton } from './loading-button';
import { StatePage } from './state-page';
import {
  signInRequiredServerSnapshot,
  signInRequiredSnapshot,
  subscribeSignInRequired
} from './state-page-signal';

const SIGN_IN_LABEL = stateActionLabel('page.sign-in', 'sign-in');

type SignInRequiredPageProps = {
  /**
   * 로그인을 시작한다. 로그인 방법은 shell이 안다 — 이 부품은 shared 층이라 인증 client를 import하지 않는다. 시작하지 못해 던지면
   * 단추를 다시 누를 수 있게 돌려놓는다.
   */
  readonly onSignIn: () => Promise<void>;
};

/** 화면 전체 상태 한 덩이다. 뒤의 화면은 남겨 두되 읽히거나 눌리지 않게 막는다. */
export function SignInRequiredPage({ onSignIn }: SignInRequiredPageProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [pending, setPending] = useState(false);
  const copy = customerStateCopy('page.sign-in');

  useEffect(() => {
    // 뒤 화면을 `inert`로 막아 Tab이 가려진 단추로 새지 않게 하고, 낭독기가 새 상태부터 읽도록 제목으로 초점을 옮긴다.
    const siblings = [...document.body.children].filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement &&
        element.dataset.slot !== 'sign-in-required' &&
        !element.inert
    );
    for (const element of siblings) element.inert = true;
    titleRef.current?.focus();
    return () => {
      for (const element of siblings) element.inert = false;
    };
  }, []);

  return createPortal(
    <div
      data-slot='sign-in-required'
      className='fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-background'
    >
      <StatePage
        art={CUSTOMER_STATES['page.sign-in'].art}
        title={copy.title}
        titleRef={titleRef}
        actions={
          <LoadingButton
            loading={pending}
            onClick={() => {
              setPending(true);
              onSignIn().catch(() => setPending(false));
            }}
          >
            {SIGN_IN_LABEL}
          </LoadingButton>
        }
      />
    </div>,
    document.body
  );
}

/**
 * transport가 401을 받아 켠 신호를 듣고 있다가 켜지면 화면 전체를 `page.sign-in`으로 바꾼다. 앱 provider가 한 번만 둔다 — 칸마다 두면
 * 같은 상태가 겹쳐 뜬다.
 */
export function SignInRequiredGate({ onSignIn }: SignInRequiredPageProps) {
  const required = useSyncExternalStore(
    subscribeSignInRequired,
    signInRequiredSnapshot,
    signInRequiredServerSnapshot
  );
  return required ? <SignInRequiredPage onSignIn={onSignIn} /> : null;
}
