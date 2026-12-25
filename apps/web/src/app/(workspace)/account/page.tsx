/**
 * @module 책임: 내 계정(`/account`)에서 세션과 돌아갈 경로를 가리고 첫 읽기를 브라우저 캐시로 넘긴 뒤, 칸을 판에 놓는다. 칸 하나는 폴더 하나다. 칸을 뺄 때는
 * 폴더를 지우고 이 파일에서 그 칸의 import, 자리(`AccountTiles`), 뼈대, 칸을 놓은 줄을 지운다. 사업장·이용권·크롬 확장은
 * `_utils/readiness-view.ts`의 준비 단계도 함께 지운다(#1250).
 */
import { systemClock } from '@eatbid/domain';
import { HydrationBoundary } from '@tanstack/react-query';
import { redirect } from 'next/navigation';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { Suspense, type ReactNode } from 'react';

import type { CurrentSessionV1Response } from '@/api/account';
import {
  accountBoardServerReads,
  getCurrentSessionFromServer,
  getResultPeriodsFromServer,
  listMyBusinessesFromServer,
  myBusinessesCacheKey,
  resultBoardQueryKeys
} from '@/api/account/server';
import { firmPagesOpen } from '@/shared/lib/firm-pages';
import { BoardCell, BoardColumn, BoardRow } from '@/shared/ui/expand-board/board-layout';
import {
  RETURN_PATH_PARAMETER,
  isSameAppReturnPath,
  loginRouteWithReturn
} from '@/shell/auth/return-path';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { BusinessTile } from './_business/components/business-tile';
import { BUSINESS_TILE } from './_business/utils/tile';
import { AccountScreen } from './_components/account-screen';
import { AccountSkeleton, AccountTileSkeleton } from './_components/account-skeleton';
import { ExtensionTile } from './_extension/components/extension-tile';
import { EXTENSION_TILE } from './_extension/utils/tile';
import { HelpTile } from './_help/components/help-tile';
import { HELP_TILE } from './_help/utils/tile';
import type { AccountFacts } from './_hooks/use-account-scope';
import { LoginTile } from './_login/components/login-tile';
import { LOGIN_TILE } from './_login/utils/tile';
import { PassTile } from './_pass/components/pass-tile';
import { PASS_TILE } from './_pass/utils/tile';

export const metadata = constructMetadata({ title: '내 계정' });

type Props = PageProps<'/account'>;

/** 칸의 자리다. 읽는 동안의 뼈대와 읽은 뒤의 칸이 같은 배치에 선다. */
function AccountTiles({
  business,
  extension,
  pass,
  login,
  help
}: Readonly<Record<'business' | 'extension' | 'pass' | 'login' | 'help', ReactNode>>) {
  return (
    <BoardColumn share={1}>
      <BoardRow share={58}>
        <BoardCell share={14} phone='tall' tile={business} />
        <BoardCell share={10} phone='full' tile={extension} />
      </BoardRow>
      <BoardRow share={42}>
        <BoardCell share={1} phone='full' tile={pass} />
        <BoardCell share={1} phone='full' tile={login} />
        <BoardCell share={1} phone='full' tile={help} />
      </BoardRow>
    </BoardColumn>
  );
}

function AccountFallback() {
  return (
    <AccountSkeleton>
      <AccountTiles
        business={<AccountTileSkeleton {...BUSINESS_TILE} />}
        extension={<AccountTileSkeleton {...EXTENSION_TILE} />}
        pass={<AccountTileSkeleton {...PASS_TILE} />}
        login={<AccountTileSkeleton {...LOGIN_TILE} />}
        help={<AccountTileSkeleton {...HELP_TILE} />}
      />
    </AccountSkeleton>
  );
}

/** 오늘과 지난 1년은 요청 때 서버가 정한다. 브라우저는 KST 날짜를 셈하지 않는다. */
function accountFacts(): AccountFacts {
  const today = systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate();
  const month = today.toPlainYearMonth();
  return {
    firmPages: firmPagesOpen(),
    today: today.toString(),
    year: { fromMonth: month.subtract({ months: 11 }).toString(), throughMonth: month.toString() }
  };
}

/** 활성 세션에서만 읽는다. 읽은 것만 넘기고, 못 읽은 것은 브라우저가 다시 불러 그 칸이 실패를 말한다. */
async function hydrationOf(session: CurrentSessionV1Response, { year }: AccountFacts) {
  if (session.state !== 'active') return undefined;
  const scope = {
    principalId: session.principalId,
    workspaceId: session.workspace.workspaceId
  };
  const span = { ...year, businessIds: [] };
  const [businesses, periods, board] = await Promise.all([
    listMyBusinessesFromServer(),
    // 성적은 곁들이는 값이다. 여기서 던지면 판 전체가 오류 화면이 된다.
    getResultPeriodsFromServer(span, 'months').catch(() => null),
    accountBoardServerReads(scope)
  ]);
  return dehydrateServerReads([
    ...(businesses.kind === 'businesses'
      ? [{ queryKey: myBusinessesCacheKey(scope), data: businesses.response }]
      : []),
    ...(periods?.kind === 'periods'
      ? [{ queryKey: resultBoardQueryKeys.periods(scope, span, 'months'), data: periods }]
      : []),
    ...board
  ]);
}

async function AccountLoader({ searchParams }: Props) {
  const requested = (await searchParams)[RETURN_PATH_PARAMETER];
  // 돌아갈 경로는 화면에 닿기 전에 좁힌다. 검증을 client로 미루면 검증 전 값이 한 번은 렌더 트리에 실린다.
  const returnPath = isSameAppReturnPath(requested) ? requested : undefined;
  const read = await getCurrentSessionFromServer();
  // web guard는 UX이고 권위는 Nest guard다. 여기서 보내지 못한 요청도 개인 자료를 받지 못한다(ADR 0032 §1).
  if (read.kind === 'session' && read.response.state === 'unauthenticated') {
    redirect(loginRouteWithReturn(returnPath ?? '/account'));
  }
  const session = read.kind === 'session' ? read.response : undefined;
  const facts = accountFacts();
  return (
    <HydrationBoundary
      state={session === undefined ? undefined : await hydrationOf(session, facts)}
    >
      <NuqsAdapter>
        <AccountScreen
          returnPath={returnPath}
          initialSession={session}
          facts={facts}
          fallback={<AccountFallback />}
        >
          <AccountTiles
            business={<BusinessTile />}
            extension={<ExtensionTile />}
            pass={<PassTile />}
            login={<LoginTile />}
            help={<HelpTile />}
          />
        </AccountScreen>
      </NuqsAdapter>
    </HydrationBoundary>
  );
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). 첫 읽기 뼈대는 이 Suspense 하나가 맡는다.
export default function AccountPage(props: Props) {
  return (
    <Suspense fallback={<AccountFallback />}>
      <AccountLoader {...props} />
    </Suspense>
  );
}
