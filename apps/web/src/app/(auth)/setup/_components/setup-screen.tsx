/**
 * @module 책임: 세션 상태에 따라 내 계정 사업장 화면의 시작하기·판(준비 순서·사업장 추가·사업장)·재로그인 안내 중 하나만 판 꼴 틀에
 * 렌더한다(screen-system §4, #1065).
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  accountQueries,
  type CurrentSessionV1Response,
  type PrivateWorkspaceScope
} from '@/api/account';
import { useAccountSession } from '@/capabilities/account';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { isAuctionReturn, loginRouteWithReturn, returnRoute } from '@/shell/auth/return-path';
import { AccountTabs } from '@/shell/layout/account-tabs';

import { AccountInitialization } from './account-initialization';
import { BusinessRegisterForm } from './business-register-form';
import { MyBusinessesPanel } from './my-businesses-panel';
import { ReadinessPanel } from './readiness-panel';
import { SetupScreenSkeleton } from './setup-screen-skeleton';

import './setup-screen.css';

interface SetupScreenProps {
  /** 서버가 이미 같은 앱 상대 경로로 좁힌 값이다. 없으면 돌아갈 곳을 만들지 않는다. */
  readonly returnPath?: string;
  /** loader가 redirect 판정에 쓴 그 답이다. 브라우저가 같은 조회를 다시 보내지 않게 첫 값으로 넘긴다. */
  readonly initialSession?: CurrentSessionV1Response;
}

/**
 * 화면 이름은 위 머리 메뉴와 같은 `내 계정`이다. 예전 제목 `내 설정`은 같은 곳을 세 이름(내 계정·사업장·내 설정)으로 불러 ui-words가
 * 반려한 말이다(#1065 B9).
 */
function SetupFrame({ children }: { readonly children: ReactNode }) {
  return (
    <PageFrame
      width='panels'
      labelledBy='setup-title'
      slot='setup-screen'
      className='setup-frame gap-4'
    >
      <PageHeader id='setup-title' title='내 계정' />
      <AccountTabs />
      {children}
    </PageFrame>
  );
}

/**
 * 보던 화면으로 돌아가는 명시적 출구다. 설정을 마쳤는지와 무관하게 언제든 돌아갈 수 있어야 한다.
 * 의미가 탐색이므로 button primitive로 감싸지 않는다. 감싸면 보조 기술에 button으로 읽힌다.
 */
function ReturnLink({ returnPath }: { readonly returnPath: string }) {
  return (
    <div>
      <Link href={returnRoute(returnPath)} className={buttonVariants({ variant: 'neutral' })}>
        {isAuctionReturn(returnPath) ? '공고로 돌아가기' : '돌아가기'}
      </Link>
    </div>
  );
}

/** 판 셋의 자리다. 사업장 수가 판 배치(한 곳이면 2400부터 판 셋)를 정하므로 목록 조회를 여기서도 읽는다 — 같은 캐시라 요청은 하나다. */
function SetupBoard({
  scope,
  accountLabel,
  canWrite
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly accountLabel: string;
  readonly canWrite: boolean;
}) {
  const businesses = useQuery(accountQueries.businesses(scope));
  const count = businesses.data?.businesses.length ?? null;
  // 사업장이 아직 없으면 추가 칸이 곧 지금 할 일이다. 곁 열 아래에 두면 빈 사업장 판만 눈에 들어오므로 사업장 자리에 세운다(spec §1.2).
  const empty = count === 0;
  return (
    <div className='setup-board' data-count={empty ? 'none' : count === 1 ? 'one' : 'many'}>
      <div className='setup-ready'>
        <ReadinessPanel
          scope={scope}
          accountLabel={accountLabel}
          businessCount={count}
          canWrite={canWrite}
        />
      </div>
      {/* 추가 칸은 늘 같은 자리의 같은 부품이고 판 자리(class)만 바뀐다. 첫 등록으로 사업장 자리에서 곁 열로 옮길 때 부품이 다시 붙으면
          `등록했어요` 알림이 사라진다(#1065 B10). */}
      <div className={empty ? 'setup-main' : 'setup-add'}>
        <BusinessRegisterForm scope={scope} canWrite={canWrite} primary={empty} />
      </div>
      {empty ? null : (
        <div className='setup-main'>
          <MyBusinessesPanel scope={scope} canWrite={canWrite} />
        </div>
      )}
    </div>
  );
}

export function SetupScreen({ returnPath, initialSession }: SetupScreenProps) {
  const view = useAccountSession(initialSession);

  if (view.error != null) {
    return (
      <SetupFrame>
        <ReadFailure subject='저장된 정보' onRetry={() => void view.refetch()} />
      </SetupFrame>
    );
  }

  if (view.isPending || view.session === undefined) {
    return <SetupScreenSkeleton />;
  }

  if (view.session.state === 'unauthenticated') {
    return (
      <SetupFrame>
        <Alert className='setup-start'>
          <AlertTitle>로그인이 필요합니다</AlertTitle>
          <AlertDescription>다시 로그인해 주세요.</AlertDescription>
        </Alert>
        <div>
          <Link href={loginRouteWithReturn(returnPath ?? '/setup')} className={buttonVariants()}>
            로그인 화면으로
          </Link>
        </div>
      </SetupFrame>
    );
  }

  const accountLabel = view.session.account.displayName ?? view.session.account.maskedEmail ?? '이';

  if (view.session.state === 'uninitialized') {
    return (
      <SetupFrame>
        <div className='setup-start grid gap-4'>
          <AccountInitialization accountLabel={accountLabel} />
          {returnPath === undefined ? null : <ReturnLink returnPath={returnPath} />}
        </div>
      </SetupFrame>
    );
  }

  return (
    <SetupFrame>
      {returnPath === undefined ? null : <ReturnLink returnPath={returnPath} />}
      <SetupBoard
        scope={{
          principalId: view.session.principalId,
          workspaceId: view.session.workspace.workspaceId
        }}
        accountLabel={view.session.account.maskedEmail ?? accountLabel}
        canWrite={view.session.workspace.role === 'owner'}
      />
    </SetupFrame>
  );
}
