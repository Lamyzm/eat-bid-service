/**
 * @module 책임: 내 지역 탭의 조회(등록 사업장·내 지역 목록·전국 지역, 고른 지역의 요약·분포·내 성적·열린 공고)를 주입받아 실행하고, 화면 상태
 * 하나로 모은다.
 *
 * 조회 함수를 주입받는 까닭은 RSC 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 판의 조회는 각자 실패할 수 있어 그 칸만 비우고
 * 화면은 선다 — 그림 하나를 못 그린 일이 화면이 사라진 일이 되면 안 된다. 목록(내 지역)을 못 읽으면 던져 route 오류 경계가 받는다.
 */
import type {
  AreaDistributionV1Response,
  AreaSummaryV1Response,
  NationalAreasV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type {
  MyAreaRecordRead,
  MyAreasOverviewRead,
  MyBusinessesRead,
  WorkBoardConditions,
  WorkBoardRead
} from '@/api/account/server';
import type { AreaRead } from '@/api/analysis/server';
import type { AnalysisPeriod, AnalysisSearch } from '@/shared/lib/analysis-search';

import { MINE_FLOOR_RATE } from './_mine/utils/mine-floor';
import { presentAreaList, type AreaListView } from './_mine/utils/present-area-list';
import {
  presentAreaPane,
  type AreaPaneView,
  type PaneBusiness
} from './_mine/utils/present-area-pane';

export interface MineReady {
  readonly kind: 'ready';
  readonly period: AnalysisPeriod;
  /** 기간 칸 숫자(그 기간으로 바꾸면 남는 공고 수)다. 고른 지역 요약을 못 읽었으면 비었다. */
  readonly periodCounts: readonly { readonly period: AnalysisPeriod; readonly count: number }[];
  readonly businesses: readonly PaneBusiness[];
  readonly businessId: string | null;
  readonly list: AreaListView;
  /** 고른 지역 판이다. 요약을 못 읽었으면 `unread`다. */
  readonly pane: AreaPaneView | { readonly kind: 'unread' };
}

export type MineView =
  | MineReady
  | { readonly kind: 'no-business' }
  | { readonly kind: 'no-area' }
  | { readonly kind: 'forbidden' };

export interface MineReaders {
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readOverview: (input: {
    readonly period: AnalysisPeriod;
  }) => Promise<MyAreasOverviewRead>;
  readonly readNational: (input: {
    readonly period: AnalysisPeriod;
    readonly floorRate?: string | null;
  }) => Promise<NationalAreasV1Response>;
  readonly readSummary: (input: {
    readonly eligibilityAreaId: string;
    readonly period: AnalysisPeriod;
    readonly floorRate?: string | null;
  }) => Promise<AreaRead<AreaSummaryV1Response>>;
  readonly readDistribution: (input: {
    readonly eligibilityAreaId: string;
    readonly period: AnalysisPeriod;
    readonly floorRate?: string | null;
  }) => Promise<AreaRead<AreaDistributionV1Response>>;
  readonly readRecord: (input: {
    readonly eligibilityAreaId: string;
    readonly period: AnalysisPeriod;
    readonly floorRate?: string | null;
  }) => Promise<MyAreaRecordRead>;
  readonly readBoard: (conditions: WorkBoardConditions) => Promise<WorkBoardRead>;
}

/** 판 칸 하나의 실패는 그 칸만 비운다. 우리 결함도 여기서 삼키지 않고 기록은 서버 로그가 한다 — 화면은 `불러오지 못했어요`를 그 칸에 둔다. */
async function settle<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch {
    return null;
  }
}

function businessesOf(read: Extract<MyBusinessesRead, { kind: 'businesses' }>): PaneBusiness[] {
  return read.response.businesses.map((business, index) => ({
    businessId: business.businessId,
    name: business.supplierLabel ?? `${index + 1}번 사업장`
  }));
}

export async function loadMyAreas(search: AnalysisSearch, readers: MineReaders): Promise<MineView> {
  const period = search.period;
  // 지역 숫자는 둘로 읽는다: 공고 수는 하한율 거름 없이, 낙찰 값 가운데·`90% 공고 N건`은 하한율 90% 공고만(core9).
  const [businessesRead, overviewRead, national, floorNational] = await Promise.all([
    readers.readBusinesses(),
    readers.readOverview({ period }),
    settle(readers.readNational({ period })),
    settle(readers.readNational({ period, floorRate: MINE_FLOOR_RATE }))
  ]);
  if (businessesRead.kind === 'forbidden' || overviewRead.kind === 'forbidden')
    return { kind: 'forbidden' };
  const businesses = businessesRead.kind === 'businesses' ? businessesOf(businessesRead) : [];
  if (businessesRead.kind === 'businesses' && businesses.length === 0)
    return { kind: 'no-business' };
  const businessId = businesses.some((business) => business.businessId === search.biz)
    ? search.biz
    : null;
  const businessName =
    businesses.find((business) => business.businessId === businessId)?.name ?? null;
  const list = presentAreaList({
    overview: overviewRead.response,
    national,
    floorNational,
    businessId,
    businessName,
    requestedId: search.r
  });
  const id = list.selectedId;
  if (id === null) return { kind: 'no-area' };
  const area = { eligibilityAreaId: id, period };
  const floorArea = { ...area, floorRate: MINE_FLOOR_RATE };
  // 요약 칸·내 성적은 이 지역 공고 전체, 답 숫자·분포·내 값 점은 하한율 90% 공고만이다(core9).
  const [summary, floorSummary, distribution, record, floorRecord, board] = await Promise.all([
    settle(readers.readSummary(area)),
    settle(readers.readSummary(floorArea)),
    settle(readers.readDistribution(floorArea)),
    settle(readers.readRecord(area)),
    settle(readers.readRecord(floorArea)),
    settle(
      readers.readBoard({
        businessIds: businessId === null ? [] : [businessId],
        eligibilityAreaIds: [id],
        items: []
      })
    )
  ]);
  const base = { kind: 'ready' as const, period, businesses, businessId, list };
  if (summary === null || summary.kind === 'not-found')
    return { ...base, periodCounts: [], pane: { kind: 'unread' } };
  const areaRow = overviewRead.response.areas.find((row) => row.reference.area.codeValueId === id);
  return {
    ...base,
    periodCounts: summary.response.facets.periods,
    pane: presentAreaPane({
      id,
      period,
      summary: summary.response,
      floorSummary: floorSummary?.kind === 'ok' ? floorSummary.response : null,
      floorRecord: floorRecord?.kind === 'record' ? floorRecord.response : null,
      distribution: distribution?.kind === 'ok' ? distribution.response : null,
      record: record?.kind === 'record' ? record.response : null,
      board: board?.kind === 'board' ? board.response : null,
      businesses,
      areaBusinessIds: areaRow?.businessIds ?? [],
      businessId
    })
  };
}
