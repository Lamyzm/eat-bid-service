/** @module 책임: 위 머리의 내 계정 자리에서 세션 상태를 그대로 보여 주고 로그인·사업장·화면 모드·eatbid 소개·로그아웃 진입만 제공한다. */
'use client';

import { notifyFailure } from '@/shared/ui/notify';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, useId, useState } from 'react';

import {
  isAccountDependencyUnavailableError,
  type CurrentSessionV1Response,
  type MyReadinessV1Response
} from '@/api/account';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/shared/ui/dropdown-menu';
import { Icons } from '@/shared/ui/icons';
import { IconLogin, IconLogout, IconSettings } from '@/shared/ui/workspace-icons';
import { signInWithGoogle } from '@/shell/auth/auth-client';
import { setupRouteWithReturn } from '@/shell/auth/return-path';
import { accountRoutes, isCurrentRoute } from '@/routing/current-route';
import { LANDING_PATH } from '@/routing/landing';
import { ACCOUNT_TRIGGER, AccountSlotFace } from './account-slot-face';
import { SetupDot } from './components/setup-dot';
import { ThemeModeItem } from './components/theme-mode-item';
import { useSignOut } from './hooks/use-sign-out';
import { useAccountSession } from './use-account-session';
import { isSameAccount } from './utils/same-account';

/** 화면 문구는 세션 계약의 상태를 그대로 옮긴다. 여기서 새 역할 판정을 만들지 않는다(ADR 0032 §5). */
function accountTitle(view: ReturnType<typeof useAccountSession>): string {
  if (isAccountDependencyUnavailableError(view.error)) return '지금은 로그인할 수 없음';
  if (view.error != null) return '계정 확인 실패';
  if (view.isPending || view.session === undefined) return '계정 확인 중';
  if (view.session.state === 'unauthenticated') return '로그인하지 않음';
  return view.session.account.displayName ?? view.session.account.maskedEmail ?? '내 계정';
}

/** 활성 세션은 사업장 이름 첫 글자로 자기 계정을 알아보게 한다. 그 밖의 상태에는 글자가 없다. */
function accountInitial(view: ReturnType<typeof useAccountSession>): string | undefined {
  if (view.error != null || view.session?.state !== 'active') return undefined;
  return Array.from(view.session.workspace.name.trim())[0];
}

/** 머리에는 활성 세션이면 `내 계정`, 아니면 그 상태를 그대로 쓴다. 상태를 감추면 로그인이 풀린 것을 모른다. */
function accountLabel(view: ReturnType<typeof useAccountSession>): string {
  return view.error == null && view.session?.state === 'active' ? '내 계정' : accountTitle(view);
}

/**
 * `usePathname`은 dynamic param route의 static shell을 만드는 동안 suspend한다(ADR 0028). 읽기를 leaf로
 * 내려 계정 슬롯 자체는 prerender하고 돌아갈 경로만 request 시점에 streaming한다.
 */
interface AccountHubProps {
  /** layout이 서버에서 읽어 넘긴 같은 요청의 세션이다. 없으면 브라우저가 직접 묻는다. */
  readonly initialSession?: CurrentSessionV1Response;
  /** 같은 요청에서 읽은 준비 상태다. 할 일이 남았는지를 단추의 점으로 보인다. */
  readonly initialReadiness?: MyReadinessV1Response;
}

export function AccountHub(props: AccountHubProps) {
  return (
    <Suspense fallback={<AccountMenu {...props} />}>
      <CurrentPathAccountMenu {...props} />
    </Suspense>
  );
}

function CurrentPathAccountMenu(props: AccountHubProps) {
  const pathname = usePathname();
  // 보던 화면에서 계정 설정으로 갔다가 그대로 돌아오게 한다. 값은 받는 쪽에서 한 번 더 판정한다.
  const current = accountRoutes.some((route) => isCurrentRoute(pathname, route));
  return <AccountMenu {...props} returnPath={current ? undefined : pathname} current={current} />;
}

function AccountMenu({
  returnPath,
  current = false,
  initialSession,
  initialReadiness
}: AccountHubProps & { readonly returnPath?: string; readonly current?: boolean }) {
  const view = useAccountSession(initialSession);
  const { signOut, pending: signingOut } = useSignOut();
  const [signingIn, setSigningIn] = useState(false);
  const pending = signingIn || signingOut;
  const dotId = useId();
  const active = view.error == null && view.session?.state === 'active' ? view.session : null;
  const unavailable = isAccountDependencyUnavailableError(view.error);
  const signedIn = view.session?.state === 'active' || view.session?.state === 'uninitialized';

  async function login() {
    setSigningIn(true);
    try {
      await signInWithGoogle(returnPath);
    } catch {
      notifyFailure('Google 로그인을 시작하지 못했어요.');
      setSigningIn(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant='ghost' className={ACCOUNT_TRIGGER} />}
        aria-label='계정 메뉴'
        aria-describedby={active === null ? undefined : dotId}
        aria-current={current ? 'page' : undefined}
      >
        <AccountSlotFace
          initial={accountInitial(view)}
          label={accountLabel(view)}
          alert={unavailable}
          mark={
            active === null ? null : (
              <SetupDot
                id={dotId}
                scope={{
                  principalId: active.principalId,
                  workspaceId: active.workspace.workspaceId
                }}
                // layout의 답은 그 요청의 계정 것이다. 다른 탭에서 계정이 바뀌었으면 쓰지 않는다(ADR 0032 §9).
                initialReadiness={
                  isSameAccount(initialSession, active) ? initialReadiness : undefined
                }
              />
            )
          }
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className='min-w-56 rounded-panel' side='bottom' align='end'>
        <DropdownMenuGroup>
          <DropdownMenuLabel>{accountTitle(view)}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLinkItem
            closeOnClick
            render={<Link href={setupRouteWithReturn(returnPath)} aria-label='사업장' />}
          >
            <IconSettings /> 사업장
          </DropdownMenuLinkItem>
          <DropdownMenuLinkItem
            closeOnClick
            render={<Link href='/help/install' aria-label='확장 설치' />}
          >
            <Icons.download /> 확장 설치
          </DropdownMenuLinkItem>
          <ThemeModeItem />
          <DropdownMenuLinkItem
            closeOnClick
            render={<Link href={LANDING_PATH} prefetch={false} aria-label='eatbid 소개' />}
          >
            <Icons.info /> eatbid 소개
          </DropdownMenuLinkItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {signedIn ? (
            <DropdownMenuItem disabled={pending} onClick={() => void signOut()}>
              <IconLogout /> 로그아웃
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled={pending || unavailable} onClick={() => void login()}>
              <IconLogin /> Google로 로그인
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
