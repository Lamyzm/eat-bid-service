/**
 * @module 책임: 결과 펼침판의 첫 읽기를 주입받아 한꺼번에 실행하고, 처음 여는 달을 정한 뒤 화면이 고를 상태 하나로 모은다. 칸은 따로 실패하므로 한 읽기가
 * 실패해도 나머지는 그대로 넘기고, 못 읽은 칸은 브라우저가 다시 불러 그 칸에서 실패를 말한다(#1180).
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import type {
  MyValueMethodWinsRead,
  MyWinnerRankingRead,
  PrivateWorkspaceScope,
  ResultAuctionsRead,
  ResultPeriodsRead,
  ResultScope,
  ResultSpan
} from '@/api/account';
import type { CurrentSessionRead, MyBusinessesRead } from '@/api/account/server';
import type { IntakeStatusV1Response } from '@/api/intake';

import { recentSpan, spanOf, withinToday, type Period } from './_utils/period';
import { scopeOfSession } from './_utils/results-scope';

/** 한 기간의 접은 칸이 쓰는 답이다. 못 읽은 것은 null이고, 빈 답으로 메우지 않는다. */
export interface SpanReads {
  readonly periods: ResultPeriodsRead | null;
  readonly methods: MyValueMethodWinsRead | null;
  readonly winners: MyWinnerRankingRead | null;
  readonly auctions: ResultAuctionsRead | null;
}

export interface ResultBoardReads extends SpanReads {
  readonly recent: ResultPeriodsRead | null;
  readonly businesses: MyBusinessesV1Response | null;
  readonly marks: IntakeStatusV1Response | null;
}

interface Loaded {
  readonly owner: PrivateWorkspaceScope;
  readonly thisMonth: string;
  readonly landingMonth: string;
  readonly reads: ResultBoardReads;
}

export type ResultBoardLoad =
  | (Loaded & {
      readonly kind: 'ready';
      readonly scope: ResultScope;
      readonly recentScope: ResultScope;
    })
  /** 보일 결과가 하나도 없는 계정이다. 등록한 사업장이 없거나, 넣은 공고가 아직 개찰되지 않았다. */
  | (Loaded & { readonly kind: 'blank'; readonly reason: 'no-business' | 'no-entries' })
  /** 주소의 사업장이 이 계정의 것이 아니다. */
  | { readonly kind: 'forbidden' }
  /** 어느 계정의 화면인지 몰라 칸을 그릴 수 없다. */
  | { readonly kind: 'failed' };

export interface ResultBoardDependencies {
  /** 고른 사업장이다. 비면 계정의 모든 사업장이다. */
  readonly businessIds: readonly string[];
  /** 주소가 고른 기간이다. 없으면 넣은 공고가 있는 가장 최근 달을 연다. */
  readonly period: Period | null;
  readonly thisMonth: string;
  readonly readPeriods: (
    scope: ResultScope,
    detail: 'months' | 'face'
  ) => Promise<ResultPeriodsRead>;
  readonly readMethods: (scope: ResultScope) => Promise<MyValueMethodWinsRead>;
  readonly readWinners: (scope: ResultScope) => Promise<MyWinnerRankingRead>;
  readonly readAuctions: (scope: ResultScope) => Promise<ResultAuctionsRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readSession: () => Promise<CurrentSessionRead>;
  readonly readMarks: () => Promise<IntakeStatusV1Response>;
}

const orNull = <Value>(read: Promise<Value>): Promise<Value | null> => read.catch(() => null);

async function readSpan(input: ResultBoardDependencies, scope: ResultScope): Promise<SpanReads> {
  const [periods, methods, winners, auctions] = await Promise.all([
    orNull(input.readPeriods(scope, 'face')),
    orNull(input.readMethods(scope)),
    orNull(input.readWinners(scope)),
    orNull(input.readAuctions(scope))
  ]);
  return { periods, methods, winners, auctions };
}

/** 넣은 공고가 있는 가장 늦은 달이다. */
function latestEntered(read: ResultPeriodsRead | null): string | null {
  if (read?.kind !== 'periods') return null;
  return read.response.months.findLast(({ figures }) => figures.entered > 0)?.month ?? null;
}

/**
 * 구간의 네 읽기는 이번 달(주소에 기간이 있으면 그 기간)로 먼저 시작한다. 대부분의 계정은 이번 달에 넣은 공고가 있어 한 번에 끝나고, 없는 계정만 찾은 달로 한
 * 번 더 읽는다.
 */
export async function loadResultBoard(input: ResultBoardDependencies): Promise<ResultBoardLoad> {
  const { businessIds, thisMonth } = input;
  const scopeOf = (span: ResultSpan): ResultScope => ({ ...span, businessIds });
  const recentScope = scopeOf(recentSpan(thisMonth));
  const period = withinToday(input.period ?? { kind: 'month', month: thisMonth }, thisMonth);
  const scope = scopeOf(spanOf(period, thisMonth));
  const [recent, listed, session, marks, first] = await Promise.all([
    orNull(input.readPeriods(recentScope, 'months')),
    orNull(input.readBusinesses()),
    orNull(input.readSession()),
    orNull(input.readMarks()),
    readSpan(input, scope)
  ]);
  if ([recent, ...Object.values(first)].some((read) => read?.kind === 'forbidden'))
    return { kind: 'forbidden' };
  const owner = session === null ? null : scopeOfSession(session);
  if (owner === null) return { kind: 'failed' };

  const businesses = listed?.kind === 'businesses' ? listed.response : null;
  const shared = { recent, businesses, marks };
  const blank = (reason: 'no-business' | 'no-entries') =>
    ({
      kind: 'blank',
      reason,
      owner,
      thisMonth,
      landingMonth: thisMonth,
      reads: { ...shared, ...first }
    }) as const;
  if (businesses?.businesses.length === 0) return blank('no-business');

  let entered = latestEntered(recent);
  // 한 해 넘게 넣지 않은 계정이다. 사업장을 좁혀 본 화면에서는 그 사업장의 빈 기간을 그대로 보인다.
  if (entered === null && recent !== null && businessIds.length === 0) {
    const whole = await orNull(
      input.readPeriods(scopeOf(spanOf({ kind: 'all' }, thisMonth)), 'months')
    );
    entered = latestEntered(whole);
    if (whole !== null && entered === null) return blank('no-entries');
  }
  const landingMonth = entered ?? thisMonth;
  if (input.period !== null || landingMonth === thisMonth)
    return {
      kind: 'ready',
      owner,
      thisMonth,
      landingMonth,
      scope,
      recentScope,
      reads: { ...shared, ...first }
    };
  const landingScope = scopeOf({ fromMonth: landingMonth, throughMonth: landingMonth });
  return {
    kind: 'ready',
    owner,
    thisMonth,
    landingMonth,
    scope: landingScope,
    recentScope,
    reads: { ...shared, ...(await readSpan(input, landingScope)) }
  };
}
