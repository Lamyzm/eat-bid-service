/**
 * @module 책임: 로그인 route의 무대를 정적 HTML로 세우고, 세션 판정과 돌아갈 경로 검증은 Suspense 안 loader로 격리한다. 이미 로그인한 사람은 여기서 갈 곳으로
 * 보낸다.
 */
import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { getCurrentSessionFromServer } from '@/api/account/server';
import { classifyRequestFailure } from '@/shared/lib/request-failure';
import {
  RETURN_PATH_PARAMETER,
  SIGN_IN_ERROR_PARAMETER,
  isSameAppReturnPath,
  returnRoute,
  setupRouteWithReturn
} from '@/shell/auth/return-path';
import { isSignInFailure } from '@/shell/auth/sign-in-error';
import { constructMetadata } from '@/shell/site/metadata';

import { LoginAnswer, LoginPanel } from './_components/login-panel';
import { DevLogin } from './_dev-login/components/dev-login';
import { readApplicationDoor } from './_progress/utils/application-door.server';
import { OpeningReplay } from './_replay/components/opening-replay';
import { ReplayPoster } from './_replay/components/replay-poster';
import { LoginStage } from './_components/login-stage';

export const metadata = constructMetadata({ title: '로그인' });

type LoginPageProps = PageProps<'/login'>;

/**
 * 서버가 답하지 못했으면 null이다. 던지면 이미 서 있는 로그인 칸이 오류 화면으로 바뀌어, 단추를 누르고 떠나던 사람까지 길을 잃는다. 우리 쪽 결함은 그대로 던진다.
 */
async function readSession() {
  try {
    return await getCurrentSessionFromServer();
  } catch (error) {
    switch (classifyRequestFailure(error)) {
      case 'timeout':
      case 'offline':
      case 'throttled':
      case 'unavailable':
        return null;
      default:
        throw error;
    }
  }
}

async function LoginLoader({
  searchParams
}: {
  readonly searchParams: LoginPageProps['searchParams'];
}) {
  const search = await searchParams;
  // 돌아갈 경로는 화면에 닿기 전에 좁힌다. 검증을 client로 미루면 검증 전 값이 한 번은 렌더 트리에 실린다.
  const requested = search[RETURN_PATH_PARAMETER];
  const hasReturnScreen = isSameAppReturnPath(requested);
  const read = await readSession();
  if (read?.kind === 'session' && read.response.state === 'active') {
    // 보던 화면 없이 로그인 화면을 다시 연 사람이 이용권을 기다리는 중이면 신청이 어디까지 왔는지 보인다.
    if (!hasReturnScreen && (await readApplicationDoor()).kind === 'waiting') {
      redirect('/login/received');
    }
    redirect(returnRoute(requested));
  }
  // 로그인은 됐지만 app 계정이 없는 사용자를 로그인 화면에 남기면 고칠 수 없는 로그인을 반복한다.
  // 돌아갈 화면은 설정으로 넘길 때도 잃지 않는다. 보던 공고로 돌아오는 것이 이 흐름의 목적이다.
  if (read?.kind === 'session' && read.response.state === 'uninitialized') {
    redirect(setupRouteWithReturn(requested));
  }
  return (
    <LoginAnswer
      authUnavailable={read?.kind === 'auth-unavailable'}
      hasReturnScreen={hasReturnScreen}
      returnedWithFailure={isSignInFailure(search[SIGN_IN_ERROR_PARAMETER])}
    />
  );
}

/**
 * 무대와 로그인 칸은 Suspense 밖에 있어 첫 HTML에 실리고, 세션을 확인하는 동안에도 누를 수 있다. 확인이 끝나면 설명 한 줄과 상태만 바뀐다.
 * 이 route에는 `loading.tsx`를 두지 않는다. 두면 다 그려진 칸이 그 경계 안에 숨은 채 실려, 빈 화면이 먼저 보이고 스크립트가 돌아야 나타난다.
 */
export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <LoginStage figure={<OpeningReplay poster={<ReplayPoster />} />}>
      <LoginPanel>
        <Suspense fallback={<LoginAnswer />}>
          <LoginLoader searchParams={searchParams} />
        </Suspense>
      </LoginPanel>
      <Suspense>
        <DevLogin searchParams={searchParams} />
      </Suspense>
    </LoginStage>
  );
}
