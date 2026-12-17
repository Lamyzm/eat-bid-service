/**
 * @module 책임: 세션 상태에 따라 내 계정 사업장 탭의 시작하기·판(준비 순서·사업장 추가·사업장·이용권)·재로그인 안내 중 하나만 렌더한다. 틀·머리·탭
 * 줄은 `account/layout`이 소유한다(screen-system §4, #1065, #317).
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';

import {
  accountQueries,
  type CurrentSessionV1Response,
  type PrivateWorkspaceScope
} from '@/api/account';
import { useAccountSession } from '@/capabilities/account';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { isAuctionReturn, loginRouteWithReturn, returnRoute } from '@/shell/auth/return-path';

import { AccountInitialization } from './account-initialization';
import { BusinessRegisterForm } from '../_business/components/business-register-form';
import { MyBusinessesPanel } from '../_business/components/my-businesses-panel';
import { PassPanel } from '../_readiness/components/pass-panel';
import { ReadinessPanel } from '../_readiness/components/readiness-panel';
import { AccountScreenSkeleton } from './account-screen-skeleton';

interface AccountScreenProps {
  /** 서버가 이미 같은 앱 상대 경로로 좁힌 값이다. 없으면 돌아갈 곳을 만들지 않는다. */
  readonly returnPath?: string;
  /** loader가 redirect 판정에 쓴 그 답이다. 브라우저가 같은 조회를 다시 보내지 않게 첫 값으로 넘긴다. */
  readonly initialSession?: CurrentSessionV1Response;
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

/**
 * 판 넷의 자리다. 사업장 수가 판 배치(한 곳이면 2400부터 판 셋)를 정하므로 목록 조회를 여기서도 읽는다 — 같은 캐시라 요청은 하나다. 이용권 판은
 * 판 폭 1760부터 오른쪽에 선다. 그보다 좁으면 준비 순서의 이용권 줄이 같은 말을 해서 그리지 않는다(account-screen.css).
 */
function AccountBoard({
  scope,
  canWrite
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly canWrite: boolean;
}) {
  const businesses = useQuery(accountQueries.businesses(scope));
  const count = businesses.data?.businesses.length ?? null;
  // 사업장이 아직 없으면 추가 칸이 곧 지금 할 일이다. 곁 열 아래에 두면 빈 사업장 판만 눈에 들어오므로 사업장 자리에 세운다(spec §1.2).
  const empty = count === 0;
  return (
    <div className='account-board' data-count={empty ? 'none' : count === 1 ? 'one' : 'many'}>
      <div className='account-ready'>
        <ReadinessPanel scope={scope} businessCount={count} canWrite={canWrite} />
      </div>
      {/* 추가 칸은 늘 같은 자리의 같은 부품이고 판 자리(class)만 바뀐다. 첫 등록으로 사업장 자리에서 곁 열로 옮길 때 부품이 다시 붙으면
          `등록했어요` 알림이 사라진다(#1065 B10). */}
      <div className={empty ? 'account-main' : 'account-add'}>
        <BusinessRegisterForm scope={scope} canWrite={canWrite} primary={empty} />
      </div>
      {empty ? null : (
        <div className='account-main'>
          <MyBusinessesPanel scope={scope} canWrite={canWrite} />
        </div>
      )}
      <div className='account-pass'>
        <PassPanel scope={scope} />
      </div>
    </div>
  );
}

export function AccountScreen({ returnPath, initialSession }: AccountScreenProps) {
  const view = useAccountSession(initialSession);

  if (view.error != null) {
    return <ReadFailure subject='저장된 정보' onRetry={() => void view.refetch()} />;
  }

  if (view.isPending || view.session === undefined) {
    return <AccountScreenSkeleton />;
  }

  if (view.session.state === 'unauthenticated') {
    return (
      <>
        <Alert className='account-start'>
          <AlertTitle>로그인이 필요해요</AlertTitle>
          <AlertDescription>다시 로그인해 주세요.</AlertDescription>
        </Alert>
        <div>
          <Link href={loginRouteWithReturn(returnPath ?? '/account')} className={buttonVariants()}>
            로그인 화면으로
          </Link>
        </div>
      </>
    );
  }

  const accountLabel = view.session.account.displayName ?? view.session.account.maskedEmail ?? '이';

  if (view.session.state === 'uninitialized') {
    return (
      <div className='account-start grid gap-4'>
        <AccountInitialization accountLabel={accountLabel} />
        {returnPath === undefined ? null : <ReturnLink returnPath={returnPath} />}
      </div>
    );
  }

  return (
    <>
      {returnPath === undefined ? null : <ReturnLink returnPath={returnPath} />}
      <AccountBoard
        scope={{
          principalId: view.session.principalId,
          workspaceId: view.session.workspace.workspaceId
        }}
        canWrite={view.session.workspace.role === 'owner'}
      />
    </>
  );
}
