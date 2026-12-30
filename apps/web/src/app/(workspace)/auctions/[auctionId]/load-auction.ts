/**
 * @module 책임: 공고 상세의 첫 읽기를 주입받아 세 걸음 — 공고와 내 것, 이 학교와 지역의 공개 사실, 최근 회차의 방식별 값 — 으로 실행하고 화면이 고를 상태 하나로
 * 모은다. 칸은 따로 실패하므로 공고를 뺀 읽기가 실패해도 나머지를 넘기고, 못 읽은 것은 브라우저가 다시 불러 그 칸에서 말한다.
 */
import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';
import type { AnalysisDistributionV1Response } from '@eatbid/contracts/api/v1/analysis';
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import type {
  MyAuctionModelValuesRead,
  MyAuctionOutcomeRead,
  MyValueMethodWinsRead,
  PrivateWorkspaceScope,
  ResultScope
} from '@/api/account';
import type { CurrentSessionRead, MyBusinessesRead } from '@/api/account/server';
import type { AnalysisDistributionQueryInput } from '@/api/analysis';
import type { AnalysisDistributionRead } from '@/api/analysis/server';
import type { AuctionRead } from '@/api/auctions/server';
import type { OrganizationBiddersRead, OrganizationRoundsRead } from '@/api/organizations';

import {
  auctionReads,
  sourceScope,
  valuedAuctionIds,
  type AuctionReads,
  type BiddersQuery,
  type RoundsQuery,
  type SchoolRead
} from './_utils/first-reads';
import { presentBusinesses } from './_utils/names';
import { noticeOf, type Notice } from './_utils/notice';
import { standingOf } from './_utils/standing';

/** 읽은 답이다. 못 읽었거나 읽을 것이 없었으면 null이다. */
export interface AuctionFirstReads {
  readonly outcome: MyAuctionOutcomeRead | null;
  readonly businesses: MyBusinessesV1Response | null;
  readonly rounds: OrganizationRoundsRead | null;
  readonly bidders: OrganizationBiddersRead | null;
  readonly market: AnalysisDistributionV1Response | null;
  readonly roster: AuctionRostersV1Response | null;
  readonly values: MyAuctionModelValuesRead | null;
  readonly source: MyValueMethodWinsRead | null;
}

export type AuctionLoad =
  | {
      readonly kind: 'ready';
      readonly scope: PrivateWorkspaceScope;
      readonly notice: Notice;
      readonly reads: AuctionReads;
      /** 방식별 값을 물은 사업장과 공고다. 브라우저가 같은 열쇠로 이어 읽는다. */
      readonly valued: {
        readonly businessIds: readonly string[];
        readonly auctionIds: readonly string[];
      };
      /** 추천의 방식을 물은 구간이다. 물을 값이 없으면 null이다. */
      readonly sourced: ResultScope | null;
      readonly first: AuctionFirstReads;
    }
  | { readonly kind: 'not-found' }
  /** 어느 계정의 화면인지 몰라 칸을 그릴 수 없다. */
  | { readonly kind: 'failed' };

export interface AuctionDependencies {
  readonly auctionId: string;
  readonly asOf: string;
  /** 주소가 고른 사업장이다. 기준은 `standing.ts`가 이 안에서 고른다. */
  readonly picked: readonly string[];
  readonly parseId: (auctionId: string) => string;
  readonly readAuction: (input: {
    readonly auctionId: string;
    readonly withRebid: boolean;
  }) => Promise<AuctionRead>;
  readonly readSession: () => Promise<CurrentSessionRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readOutcome: (input: {
    readonly auctionId: string;
    readonly beforeOpening: boolean;
  }) => Promise<MyAuctionOutcomeRead>;
  readonly readRounds: (input: SchoolRead<RoundsQuery>) => Promise<OrganizationRoundsRead>;
  readonly readBidders: (input: SchoolRead<BiddersQuery>) => Promise<OrganizationBiddersRead>;
  readonly readMarket: (input: AnalysisDistributionQueryInput) => Promise<AnalysisDistributionRead>;
  readonly readRosters: (input: {
    readonly ids: readonly string[];
  }) => Promise<AuctionRostersV1Response>;
  readonly readValues: (input: {
    readonly businessIds: readonly string[];
    readonly auctionIds: readonly string[];
  }) => Promise<MyAuctionModelValuesRead>;
  readonly readSource: (scope: ResultScope) => Promise<MyValueMethodWinsRead>;
}

function scopeOf(session: CurrentSessionRead | null): PrivateWorkspaceScope | null {
  if (session?.kind !== 'session' || session.response.state !== 'active') return null;
  const { principalId, workspace } = session.response;
  return { principalId, workspaceId: workspace.workspaceId };
}

/** 칸 하나를 위한 읽기의 실패는 그 칸만 비운다. 읽을 조건이 없으면 부르지 않는다. */
function settle<Input, Output>(
  input: Input | null,
  read: (input: Input) => Promise<Output>
): Promise<Output | null> {
  return input === null ? Promise.resolve(null) : read(input).catch(() => null);
}

export async function loadAuction(dependencies: AuctionDependencies): Promise<AuctionLoad> {
  let auctionId: string;
  try {
    auctionId = dependencies.parseId(dependencies.auctionId);
  } catch {
    return { kind: 'not-found' };
  }
  const [read, outcome, listed, session] = await Promise.all([
    dependencies.readAuction({ auctionId, withRebid: true }),
    dependencies.readOutcome({ auctionId, beforeOpening: true }).catch(() => null),
    dependencies.readBusinesses().catch(() => null),
    dependencies.readSession().catch(() => null)
  ]);
  if (read.kind === 'not-found' || outcome?.kind === 'not-found') return { kind: 'not-found' };
  const scope = scopeOf(session);
  if (scope === null) return { kind: 'failed' };

  const notice = noticeOf(read.response);
  const mine = outcome?.kind === 'outcome' ? outcome.response : null;
  const rosterOpen = mine?.state === 'opened';
  const reads = auctionReads(notice, dependencies.asOf, rosterOpen);
  const [rounds, bidders, market, roster] = await Promise.all([
    settle(reads.rounds, dependencies.readRounds),
    settle(reads.bidders, dependencies.readBidders),
    settle(reads.market, dependencies.readMarket),
    settle(rosterOpen ? { ids: [auctionId] } : null, dependencies.readRosters)
  ]);

  const businesses = listed?.kind === 'businesses' ? listed.response : null;
  const standing = standingOf(presentBusinesses(businesses), dependencies.picked, mine);
  const valued = {
    businessIds: standing === null ? [] : [standing.businessId],
    auctionIds: valuedAuctionIds(
      auctionId,
      rosterOpen,
      rounds?.kind === 'rounds' ? rounds.response.rounds.map((round) => round.auctionId) : []
    )
  };
  const sourced =
    standing === null || valued.auctionIds.length === 0
      ? null
      : sourceScope(standing.businessId, notice, dependencies.asOf);
  const [values, source] = await Promise.all([
    settle(sourced === null ? null : valued, dependencies.readValues),
    settle(sourced, dependencies.readSource)
  ]);
  return {
    kind: 'ready',
    scope,
    notice,
    reads,
    valued,
    sourced,
    first: {
      outcome,
      businesses,
      rounds,
      bidders,
      market: market?.kind === 'distribution' ? market.response : null,
      roster,
      values,
      source
    }
  };
}
