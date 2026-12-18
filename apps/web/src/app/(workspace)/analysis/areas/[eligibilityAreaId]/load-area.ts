/**
 * @module 책임: 지역 상세의 조회(요약·분포·낙찰 점·학교 표·낙찰 업체 표·전국 지역, 계정 몫의 사업장·내 성적·열린 공고)를 주입받아 실행하고,
 * 화면 상태 하나(`ready`·`empty`·`not-found`)로 모은다.
 *
 * 조회 함수를 주입받는 까닭은 RSC 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 요약이 화면의 뼈라 못 읽으면 던져 route 오류 경계가
 * 받고, 나머지 칸은 각자 실패해 그 칸만 비운다 — 표 하나를 못 읽은 일이 화면이 사라진 일이 되면 안 된다.
 */
import type {
  AreaDistributionV1Response,
  AreaOrganizationsV1Response,
  AreaSummaryV1Response,
  AreaWinnersV1Response,
  NationalAreasV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type {
  MyAreaRecordRead,
  MyBusinessesRead,
  WorkBoardConditions,
  WorkBoardRead
} from '@/api/account/server';
import type { AreaAwardPointsRead, AreaInput, AreaRead } from '@/api/analysis/server';
import { formatCount } from '@/shared/lib/number-format';
import type { AnswerNumberView } from '@/shared/ui/answer-number';
import type { AreaFigureText } from '@/entities/area-figure/utils/area-figure';

import { presentAwards, type AwardsView } from './_distribution/utils/present-awards';
import { presentConditions, type ConditionsView } from './_distribution/utils/present-conditions';
import { presentMonths, type MonthsView } from './_months/utils/present-months';
import type { AreaSearch } from './_utils/area-search';
import {
  basisText,
  presentAnswer,
  presentHeading,
  presentSiblings,
  presentStats,
  type AreaHeadingView,
  type Section,
  type SiblingView
} from './_utils/present-area';
import {
  presentOpen,
  presentRecord,
  type AreaBusiness,
  type OpenView,
  type RecordView
} from './_utils/present-mine';
import {
  presentSchools,
  presentWinners,
  type SchoolRowView,
  type WinnerRowView
} from './_utils/present-tables';

export interface AreaReady {
  readonly kind: 'ready';
  readonly id: string;
  readonly heading: AreaHeadingView;
  readonly answer: AnswerNumberView;
  /** 답 숫자 위 표본 글 `공고 1,296건`이다. 표본이 모자라면 null이다. */
  readonly answerSample: string | null;
  readonly stats: readonly { readonly term: string; readonly detail: AreaFigureText }[];
  readonly conditions: ConditionsView;
  readonly awards: AwardsView;
  /** 첫 그림(낙찰 값 분포 막대, core9)의 서버 구간이다. 표본이 모자라거나 못 읽었으면 null이고 그림은 점 그림·공고 표로 남는다. */
  readonly bars: AreaDistributionV1Response | null;
  readonly months: MonthsView;
  readonly schools: Section<{ readonly kind: 'rows'; readonly rows: readonly SchoolRowView[] }>;
  readonly winners: Section<{ readonly kind: 'rows'; readonly rows: readonly WinnerRowView[] }>;
  readonly businesses: readonly AreaBusiness[];
  readonly record: RecordView;
  readonly open: OpenView;
  readonly siblings: Section<{
    readonly kind: 'rows';
    readonly sidoName: string | null;
    readonly rows: readonly SiblingView[];
  }>;
  readonly basis: string | null;
}

/** 고른 기간에 공고가 한 건도 없는 지역이다. 조건을 걸어 0건이 된 것과 가른다(그때는 조건 판이 남아 풀 수 있다). */
export interface AreaEmpty {
  readonly kind: 'empty';
  readonly id: string;
  readonly heading: AreaHeadingView;
  readonly siblings: AreaReady['siblings'];
}

export type AreaView = AreaReady | AreaEmpty | { readonly kind: 'not-found' };

type AreaQuery = Omit<AreaInput, 'signal'>;

export interface AreaReaders {
  readonly readSummary: (input: AreaQuery) => Promise<AreaRead<AreaSummaryV1Response>>;
  readonly readDistribution: (input: AreaQuery) => Promise<AreaRead<AreaDistributionV1Response>>;
  readonly readOrganizations: (input: AreaQuery) => Promise<AreaRead<AreaOrganizationsV1Response>>;
  readonly readWinners: (input: AreaQuery) => Promise<AreaRead<AreaWinnersV1Response>>;
  readonly readAwardPoints: (input: {
    readonly eligibilityAreaId: string;
    readonly period: AreaQuery['period'];
    readonly floorRate: null;
    readonly baseAmountNear: null;
    readonly off: readonly [];
  }) => Promise<AreaAwardPointsRead>;
  readonly readNational: (input: {
    readonly period: AreaQuery['period'];
  }) => Promise<NationalAreasV1Response>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readRecord: (input: AreaQuery) => Promise<MyAreaRecordRead>;
  readonly readBoard: (conditions: WorkBoardConditions) => Promise<WorkBoardRead>;
}

/** 칸 하나의 실패는 그 칸만 비운다. 기록은 서버 로그가 하고 화면은 그 칸에 `불러오지 못했어요`를 둔다. */
async function settle<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch {
    return null;
  }
}

const okOf = <T>(read: AreaRead<T> | null): T | null =>
  read?.kind === 'ok' ? read.response : null;

/** 주소의 지역 id는 참가제한지역 code value의 숫자 id다(AGENTS 2). 숫자가 아니면 서버에 묻지 않고 없는 지역이다. */
const AREA_ID = /^[1-9]\d{0,18}$/;

function businessesOf(read: MyBusinessesRead | null): {
  readonly list: readonly AreaBusiness[];
  readonly suppliers: ReadonlyMap<string, string>;
} {
  if (read?.kind !== 'businesses') return { list: [], suppliers: new Map() };
  const list = read.response.businesses.map((business, index) => ({
    businessId: business.businessId,
    name: business.supplierLabel ?? `사업장 ${index + 1}`
  }));
  const suppliers = new Map(
    read.response.businesses.flatMap((business, index) =>
      business.supplier.kind === 'linked'
        ? [[business.supplier.supplierPartyId, list[index]?.name ?? '사업장'] as const]
        : []
    )
  );
  return { list, suppliers };
}

/** 권한 없음(사업장 등록 전)과 없는 지역은 넣은 기록이 없는 것과 같은 칸이다. 읽기 실패만 `unread`다. */
function recordOf(read: MyAreaRecordRead | null, businesses: readonly AreaBusiness[]): RecordView {
  if (read === null) return { kind: 'unread' };
  if (read.kind !== 'record') return { kind: 'empty' };
  return presentRecord(read.response, businesses);
}

/** 같은 시도 `전체` 코드로 연 공고 수다. 전국 응답의 그 시도 전체 줄이고, 못 읽었으면 null이다. */
function wholeSidoCountOf(
  national: Awaited<ReturnType<AreaReaders['readNational']>> | null,
  summary: AreaSummaryV1Response
): number | null {
  const sidoId = summary.area.sido?.codeValueId;
  if (national === null || sidoId === undefined) return null;
  const sido = national.sidos.find((row) => row.sido.codeValueId === sidoId);
  if (sido === undefined) return null;
  return sido.whole?.auctionCount ?? 0;
}

export async function loadArea(
  eligibilityAreaId: string,
  search: AreaSearch,
  readers: AreaReaders
): Promise<AreaView> {
  if (!AREA_ID.test(eligibilityAreaId)) return { kind: 'not-found' };
  const query: AreaQuery = {
    eligibilityAreaId,
    period: search.period,
    floorRate: search.floor,
    baseAmountBand: search.band
  };
  const [summary, distribution, organizations, winners, points, national, businessesRead, record] =
    await Promise.all([
      readers.readSummary(query),
      settle(readers.readDistribution(query)),
      settle(readers.readOrganizations(query)),
      settle(readers.readWinners(query)),
      settle(
        readers.readAwardPoints({
          eligibilityAreaId,
          period: search.period,
          floorRate: null,
          baseAmountNear: null,
          off: []
        })
      ),
      settle(readers.readNational({ period: search.period })),
      settle(readers.readBusinesses()),
      settle(readers.readRecord(query))
    ]);
  if (summary.kind === 'not-found') return { kind: 'not-found' };
  const response = summary.response;
  const heading = presentHeading(response, search.period);
  const siblings = presentSiblings(national, response);
  const conditioned = search.floor !== null || search.band !== null;
  if (response.summary.auctionCount === 0 && !conditioned)
    return { kind: 'empty', id: eligibilityAreaId, heading, siblings };
  const businesses = businessesOf(businessesRead);
  // 열린 공고는 계정 사업장의 넣을 공고 판을 이 지역으로 거른 것이다. 사업장이 없으면 판이 없다.
  const board =
    businesses.list.length === 0
      ? null
      : await settle(
          readers.readBoard({ businessIds: [], eligibilityAreaIds: [eligibilityAreaId], items: [] })
        );
  const aboveFloor = response.summary.aboveFloorPp;
  return {
    kind: 'ready',
    id: eligibilityAreaId,
    heading,
    answer: presentAnswer(response),
    answerSample: aboveFloor.kind === 'value' ? `공고 ${formatCount(aboveFloor.count)}` : null,
    stats: presentStats(response, search.period, wholeSidoCountOf(national, response)),
    conditions: presentConditions(response, search),
    awards: presentAwards({
      summary: response,
      points: points?.kind === 'points' ? points.response : null,
      organizations: okOf(organizations)
    }),
    bars: okOf(distribution)?.tooFew === false ? okOf(distribution) : null,
    months: presentMonths(okOf(distribution)),
    schools: presentSchools(okOf(organizations)),
    winners: presentWinners(okOf(winners), businesses.suppliers),
    businesses: businesses.list,
    record: recordOf(record, businesses.list),
    open: presentOpen(board?.kind === 'board' ? board.response : null, businesses.list),
    siblings,
    basis: basisText(response.meta)
  };
}
