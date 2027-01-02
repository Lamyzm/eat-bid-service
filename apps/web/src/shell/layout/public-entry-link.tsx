/**
 * @module 책임: 공개 화면 머리의 입구 하나를 그린다. 로그인하지 않았으면 `로그인`, 이 브라우저에 로그인이 있으면 `내 홈`이다(#1706).
 *
 * 화면은 정적으로 만들므로 서버 HTML은 늘 `로그인`이고, 브라우저가 세션을 알아낸 뒤에만 바꾼다. 바꿀 때 `로그인` 글자를 보이지 않게 남겨 단추의 폭이 그대로라
 * 머리가 움직이지 않는다. 여기서 아는 것은 로그인이 있는지 하나뿐이고 계정과 사업장은 읽지 않는다.
 *
 * 세션 답이 hydration보다 먼저 오면 서버 HTML과 첫 client 렌더가 갈리므로, hydration이 끝난 렌더부터 세션을 반영한다.
 */
'use client';

import Link from 'next/link';
import { useSyncExternalStore, type ComponentProps } from 'react';

import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';
import { useProviderSubject } from '@/shell/auth/auth-client';
import { cn } from '@/shared/lib/cn';

const never = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

type Look = Omit<ComponentProps<typeof Link>, 'href' | 'children'> & {
  readonly 'data-slot'?: string;
};

export function PublicEntryLink({ className, ...look }: Look) {
  const hydrated = useSyncExternalStore(never, inBrowser, onServer);
  const subject = useProviderSubject();
  const signedIn = hydrated && typeof subject === 'string';
  if (!signedIn)
    return (
      <Link {...look} href='/login' className={className}>
        로그인
      </Link>
    );
  return (
    <Link {...look} href={DASHBOARD_HOME_PATH} className={cn(className, 'relative')}>
      <span aria-hidden className='invisible'>
        로그인
      </span>
      <span className='absolute inset-0 flex items-center justify-center'>내 홈</span>
    </Link>
  );
}
