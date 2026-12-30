/**
 * @module 책임: 공고 하나에서 상세 화면의 첫 읽기 조건 — 이 학교 지난 회차, 자주 넣는 업체, 지역의 지난 1년 낙찰 분포, 방식별 값과 추천의 방식 — 을 만든다. 조건을 만들
 * 재료가 없으면 null이고 그 칸은 읽지 않는다.
 */
import { CODE_SCHEME_NAMES } from '@eatbid/contracts/atoms/code-scheme-names';

import type { ResultScope } from '@/api/account';
import type { AnalysisDistributionQueryInput } from '@/api/analysis';
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays,
  kstMonthTextOf
} from '@/shared/lib/instant-clock';

import type { Notice } from './notice';

/** 접힌 칸의 점 그림이 그리는 회차 수다. 명단의 점은 이만큼만 받는다. */
const RECENT_ROUNDS = 12;
/** 방식별 값을 한 번에 묻는 공고 수의 끝이다(계약의 상한). */
const VALUED_ROUNDS = 100;
const YEAR_DAYS = 365;

export interface SchoolRead<Query> {
  readonly organizationId: string;
  readonly query: Query;
}

export interface RoundsQuery {
  readonly period: '24m';
  readonly items?: Notice['items'][number][];
  readonly before?: string;
  readonly include: ['points'];
  readonly pointsLimit: typeof RECENT_ROUNDS;
}

export interface BiddersQuery {
  readonly period: '24m';
  readonly items?: Notice['items'][number][];
}

export interface AuctionReads {
  readonly rounds: SchoolRead<RoundsQuery> | null;
  readonly bidders: SchoolRead<BiddersQuery> | null;
  readonly market: AnalysisDistributionQueryInput | null;
}

function two(value: number): string {
  return String(value).padStart(2, '0');
}

/** 개찰 시각 바로 다음 초다. 회차 조회의 `before`는 그 시각을 뺀 앞이라, 명단이 나온 이 공고까지 담는다. */
function justAfter(instant: string): string {
  const next = instantMilliseconds(instant) + 1_000;
  const seconds = Math.floor(next / 1_000) % 60;
  const minutes = Math.floor(next / 60_000) % 60;
  const hours = Math.floor(next / 3_600_000) % 24;
  // KST 날짜 글 함수에 9시간을 빼 넣어 UTC 날짜 글을 얻는다.
  return `${kstDateTextOf(next - 9 * 3_600_000)}T${two(hours)}:${two(minutes)}:${two(seconds)}Z`;
}

export function auctionReads(notice: Notice, asOf: string, rosterOpen: boolean): AuctionReads {
  const { organizationId, openedAt } = notice;
  const items = notice.items.length === 0 ? {} : { items: [...notice.items] };
  const before = openedAt === null ? {} : { before: rosterOpen ? justAfter(openedAt) : openedAt };
  return {
    rounds:
      organizationId === null
        ? null
        : {
            organizationId,
            query: {
              period: '24m',
              ...items,
              ...before,
              include: ['points'],
              pointsLimit: RECENT_ROUNDS
            }
          },
    bidders:
      organizationId === null ? null : { organizationId, query: { period: '24m', ...items } },
    market: marketRead(notice, asOf)
  };
}

function marketRead(notice: Notice, asOf: string): AnalysisDistributionQueryInput | null {
  const { organizationId, floorRate, awardMethodId, sido, items } = notice;
  if (organizationId === null || floorRate === null || awardMethodId === null || sido === null)
    return null;
  const today = kstDateTextOf(instantMilliseconds(asOf));
  return {
    organizationId,
    from: kstDateTextOfDays(kstDateDays(today) - YEAR_DAYS),
    to: today,
    dateBasis: 'opened',
    comparisonScope: 'region',
    comparisonRegionScheme: CODE_SCHEME_NAMES.auctionLocationSido,
    comparisonRegionCodeValueId: sido.codeValueId,
    floorRate,
    awardMethodCodeValueId: awardMethodId,
    ...(items.length === 0 ? {} : { items: [...items] }),
    rateBasis: 'base',
    include: 'summary'
  };
}

/**
 * 기준 사업장의 추천이 달마다 어느 방식과 같은지를 물을 구간이다. 지난 회차는 이 공고의 앞 24달이므로 이 공고의 달에서 두 해 앞 같은 달까지 담는다. 아직 오지 않은
 * 달은 물을 것이 없다.
 */
export function sourceScope(
  businessId: string,
  { openedAt }: Pick<Notice, 'openedAt'>,
  asOf: string
): ResultScope {
  const now = instantMilliseconds(asOf);
  const last = openedAt === null ? now : Math.min(now, instantMilliseconds(openedAt));
  const throughMonth = kstMonthTextOf(last);
  const [year, month] = throughMonth.split('-');
  return { businessIds: [businessId], fromMonth: `${Number(year) - 2}-${month}`, throughMonth };
}

/** 방식별 값을 물을 공고다. 개찰 전 공고는 재생할 명단이 없어 뺀다. */
export function valuedAuctionIds(
  auctionId: string,
  rosterOpen: boolean,
  roundIds: readonly string[]
): readonly string[] {
  return (rosterOpen ? [...new Set([auctionId, ...roundIds])] : roundIds).slice(0, VALUED_ROUNDS);
}
