/**
 * @module 책임: 홈의 첫 읽기(홈 집계·낙찰 순위·등록 사업장)를 주입받아 한꺼번에 실행하고, 화면이 고를 상태 하나로 모은다. 칸은 따로 실패하므로 한 읽기가
 * 실패해도 나머지는 그대로 넘기고, 못 읽은 칸은 브라우저가 다시 불러 그 칸에서 실패를 말한다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import type { MyHomeRead, MyWinnerRankingRead, PrivateWorkspaceScope } from '@/api/account';
import type { CurrentSessionRead, MyBusinessesRead } from '@/api/account/server';

/** 읽은 답이다. 못 읽은 것은 null이고, 빈 답으로 메우지 않는다. */
export interface HomeFirstReads {
  readonly home: MyHomeRead | null;
  readonly ranking: MyWinnerRankingRead | null;
  readonly businesses: MyBusinessesV1Response | null;
}

export type HomeLoad =
  | {
      readonly kind: 'ready';
      readonly scope: PrivateWorkspaceScope;
      readonly reads: HomeFirstReads;
    }
  /** 주소의 사업장이 이 계정의 것이 아니다. */
  | { readonly kind: 'forbidden' }
  /** 어느 계정의 화면인지 몰라 칸을 그릴 수 없다. */
  | { readonly kind: 'failed' };

export interface HomeDependencies {
  /** 고른 사업장이다. 비면 계정의 모든 사업장이다. */
  readonly businessIds: readonly string[];
  readonly readHome: (businessIds: readonly string[]) => Promise<MyHomeRead>;
  readonly readRanking: (businessIds: readonly string[]) => Promise<MyWinnerRankingRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readSession: () => Promise<CurrentSessionRead>;
}

function scopeOfSession(session: CurrentSessionRead | null): PrivateWorkspaceScope | null {
  if (session?.kind !== 'session' || session.response.state !== 'active') return null;
  const { principalId, workspace } = session.response;
  return { principalId, workspaceId: workspace.workspaceId };
}

/** 서로 기다리지 않게 한꺼번에 시작한다. 순위와 홈 집계가 모두 무거운 조회라 차례로 부르면 첫 화면이 그 합만큼 늦는다. */
export async function loadHome(dependencies: HomeDependencies): Promise<HomeLoad> {
  const { businessIds } = dependencies;
  const [home, ranking, listed, session] = await Promise.all([
    dependencies.readHome(businessIds).catch(() => null),
    dependencies.readRanking(businessIds).catch(() => null),
    dependencies.readBusinesses().catch(() => null),
    dependencies.readSession().catch(() => null)
  ]);
  if (home?.kind === 'forbidden' || ranking?.kind === 'forbidden') return { kind: 'forbidden' };
  const scope = scopeOfSession(session);
  if (scope === null) return { kind: 'failed' };
  return {
    kind: 'ready',
    scope,
    reads: {
      home,
      ranking,
      businesses: listed?.kind === 'businesses' ? listed.response : null
    }
  };
}
