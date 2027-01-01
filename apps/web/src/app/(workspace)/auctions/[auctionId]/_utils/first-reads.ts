/**
 * @module 책임: 공고 하나에서 상세 화면의 첫 읽기 조건 — 이 학교 지난 회차, 자주 넣는 업체, 지역의 지난 1년 낙찰 분포, 방식별 값, 기준 사업장의 최근 1년 — 을 만든다. 조건을 만들
 * 재료가 없으면 null이고 그 칸은 읽지 않는다.
 */
import { CODE_SCHEME_NAMES } from '@eatbid/contracts/atoms/code-scheme-names';

import type { ResultSpan } from '@/api/account';
import type { AnalysisDistributionQueryInput } from '@/api/analysis';
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays
} from '@/shared/lib/instant-clock';
import { kstDayOf, shiftMonth } from '@/shared/lib/kst-text';

import type { Notice } from './notice';

/** 접힌 칸의 점 그림이 그리는 회차 수다. 명단의 점은 이만큼만 받는다. */
const RECENT_ROUNDS = 12;
/** 방식별 값을 한 번에 묻는 공고 수의 끝이다(계약의 상한). */
const VALUED_ROUNDS = 100;
const YEAR_DAYS = 365;
const YEAR_MONTHS = 12;

export interface SchoolRead<Query> {
  readonly organizationId: string;
  readonly query: Query;
}

export interface RoundsQuery {
  readonly period: '24m';
  readonly items?: Notice['items'][number][];
  /** 개찰 전 공고는 그 개찰보다 앞선 회차만 본다. */
  readonly before?: string;
  /** 명단이 나온 공고는 그 앞뒤의 회차를 함께 본다. */
  readonly around?: string;
  readonly include: ['points', 'below-floor'];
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
  /** 이번 달까지 열두 달이다. 홈의 `최근 1년`과 같은 달이라 한 사업장의 수가 두 화면에서 같다. */
  readonly year: ResultSpan;
}

export function auctionReads(notice: Notice, asOf: string, rosterOpen: boolean): AuctionReads {
  const { organizationId, openedAt } = notice;
  const thisMonth = kstDayOf(asOf).slice(0, 7);
  const items = notice.items.length === 0 ? {} : { items: [...notice.items] };
  const when = openedAt === null ? {} : rosterOpen ? { around: openedAt } : { before: openedAt };
  return {
    rounds:
      organizationId === null
        ? null
        : {
            organizationId,
            query: {
              period: '24m',
              ...items,
              ...when,
              include: ['points', 'below-floor'],
              pointsLimit: RECENT_ROUNDS
            }
          },
    bidders:
      organizationId === null ? null : { organizationId, query: { period: '24m', ...items } },
    market: marketRead(notice, asOf),
    year: { fromMonth: shiftMonth(thisMonth, 1 - YEAR_MONTHS), throughMonth: thisMonth }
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
 * 방식별 값을 물을 공고다. 개찰 전 공고는 재생할 명단이 없어 뺀다. 상한을 넘으면 이 공고에 가까운 회차를 남긴다. 회차는 늦게 개찰한 것부터 받는다 — 부르는 자리마다
 * 차례가 같아야 같은 답을 함께 쓴다.
 */
export function valuedAuctionIds(
  auctionId: string,
  rosterOpen: boolean,
  roundIds: readonly string[]
): readonly string[] {
  const others = roundIds.filter((id) => id !== auctionId);
  const room = rosterOpen ? VALUED_ROUNDS - 1 : VALUED_ROUNDS;
  const at = Math.max(0, roundIds.indexOf(auctionId));
  const start = Math.max(0, Math.min(at - Math.floor(room / 2), others.length - room));
  const near = others.slice(start, start + room);
  return rosterOpen ? [auctionId, ...near] : near;
}
