/**
 * @module 책임: 세션 상태에 따라 내 계정의 판·시작하기·재로그인 안내·실패 가운데 하나를 고른다. 판의 칸과 뼈대는 `page.tsx`가 넣고, 여기서는 칸이 함께 쓰는
 * 사실을 나눠 준다.
 */
'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import type { CurrentSessionV1Response } from '@/api/account';
import { useAccountSession } from '@/capabilities/account';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';
import { loginRouteWithReturn } from '@/shell/auth/return-path';

import { AccountScopeContext, type AccountFacts } from '../_hooks/use-account-scope';
import { AccountHeader } from './account-header';
import { AccountInitialization } from './account-initialization';
import { SetupSteps } from './setup-steps';

interface AccountScreenProps {
  /** 서버가 이미 같은 앱 상대 경로로 좁힌 값이다. */
  readonly returnPath?: string;
  /** loader가 redirect 판정에 쓴 그 답이다. 브라우저가 같은 조회를 다시 보내지 않게 첫 값으로 넘긴다. */
  readonly initialSession?: CurrentSessionV1Response;
  readonly facts: AccountFacts;
  /** 세션을 아직 모르는 동안의 화면이다. */
  readonly fallback: ReactNode;
  /** 판에 놓을 칸이다. */
  readonly children: ReactNode;
}

export function AccountScreen({
  returnPath,
  initialSession,
  facts,
  fallback,
  children
}: AccountScreenProps) {
  const view = useAccountSession(initialSession);

  if (view.error != null) {
    return (
      <BoardScreen header={<AccountHeader returnPath={returnPath} />}>
        <ReadFailure subject='저장된 정보' onRetry={() => void view.refetch()} />
      </BoardScreen>
    );
  }
  // 서버는 로그인 주체를 볼 수 없어 여기까지 늘 "아직 모름"이다. 관측 전에는 같은 요청에서 읽은 답으로 그려야 서버가 보낸 HTML에 판이 서고, 브라우저가 주체를
  // 먼저 알게 되어도 같은 그림이 나온다. 관측한 뒤에 답이 없으면 계정이 바뀐 것이라 앞 사람의 답을 쓰지 않는다.
  const session = view.session ?? (view.isObserved ? undefined : initialSession);
  if (session === undefined) return fallback;
  switch (session.state) {
    case 'unauthenticated':
      return (
        <BoardScreen header={<AccountHeader />}>
          <div className='grid max-w-md gap-4'>
            <Alert>
              <AlertTitle>로그인이 필요해요</AlertTitle>
              <AlertDescription>다시 로그인해 주세요.</AlertDescription>
            </Alert>
            <Link
              href={loginRouteWithReturn(returnPath ?? '/account')}
              className={buttonVariants({ className: 'justify-self-start' })}
            >
              로그인 화면으로
            </Link>
          </div>
        </BoardScreen>
      );
    case 'uninitialized':
      return (
        <BoardScreen header={<AccountHeader returnPath={returnPath} />}>
          <div className='max-w-md'>
            <AccountInitialization
              accountLabel={session.account.displayName ?? session.account.maskedEmail ?? '이'}
            />
          </div>
        </BoardScreen>
      );
    case 'active':
      return (
        <AccountScopeContext
          value={{
            ...facts,
            scope: {
              principalId: session.principalId,
              workspaceId: session.workspace.workspaceId
            },
            canWrite: session.workspace.role === 'owner',
            accountLabel: session.account.maskedEmail ?? session.account.displayName
          }}
        >
          <BoardScreen header={<AccountHeader returnPath={returnPath} steps={<SetupSteps />} />}>
            <ExpandBoard label='내 계정'>{children}</ExpandBoard>
          </BoardScreen>
        </AccountScopeContext>
      );
  }
}
