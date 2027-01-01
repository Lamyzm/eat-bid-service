/**
 * @module 책임: 새 넣을 공고(`/work`, #1249)가 읽는 조회를 재현하는 브라우저 검증 전용 fixture 응답기다. 쿠키 `fixture-work-<사업장 수>[-<장면>]`
 * 계정에만 답한다. 제품 코드는 import하지 않는다.
 */
import { areaMarketV1Operations } from '@eatbid/contracts/api/v1/analysis';
import { auctionV1Operations } from '@eatbid/contracts/api/v1/auctions';
import { intakeStatusV1ResponseSchema, intakeV1Operations } from '@eatbid/contracts/api/v1/intake';
import {
  meV1Operations,
  myBidHistorySummaryV1Operations,
  myEnteredAuctionsV1Operations,
  myNoticeValuesV1Operations,
  myReadinessV1Operations,
  myReadinessV1ResponseSchema,
  myValueMethodWinsV1Operations
} from '@eatbid/contracts/api/v1/me';

import { BOARD_ORGANIZATION_ID, NOT_ENTERED_ORGANIZATION_ID } from './auction-board/world';
import { methodsResponse } from './home/responses';
import { homeSource, linkedBusinesses } from './home/source';
import { HOUR, instantSecondsIso } from './open-auction-rows';
import { workAccountOf, workBusinesses, type WorkAccount } from './work/account';
import { workDetailResponse } from './work/detail-response';
import { nationwideResponse } from './work/nationwide';
import { openWorkNotices, type WorkNotice } from './work/notices';
import { waitsForOpening } from './split-values';
import {
  bidHistoryResponse,
  enteredResponse,
  noticeValuesResponse,
  organizationBiddersResponse,
  organizationRoundsResponse
} from './work/private-responses';
import { noticeListResponse, noticeSummaryResponse } from './work/responses';

const SLOW_MILLISECONDS = 1_800;
const MULTIPLE = new Set([
  'eligibilityArea',
  'items',
  'include',
  'facetAreas',
  'ids',
  'businessId'
]);

/** 같은 이름이 여럿인 query는 배열로 편다. 배열로 받는 칸은 값이 하나여도 배열이다. */
function queryOf(params: URLSearchParams): Record<string, string | string[]> {
  return Object.fromEntries(
    [...new Set(params.keys())].map((key) => [
      key,
      MULTIPLE.has(key) ? params.getAll(key) : params.get(key)!
    ])
  );
}

function problem(status: 403 | 503): Response {
  const code = status === 403 ? 'FORBIDDEN' : 'DEPENDENCY_UNAVAILABLE';
  return Response.json(
    {
      type: `https://eatbid.dev/problems/${code.toLowerCase().replaceAll('_', '-')}`,
      title: status === 403 ? '접근할 수 없음' : '의존성을 사용할 수 없음',
      status,
      code,
      requestId: `fixture-work-${status}`
    },
    { status }
  );
}

function intakeStatus(late: boolean) {
  const now = Date.now();
  const last = instantSecondsIso(now - (late ? 3 * HOUR : 4 * 60_000));
  const lane = { state: late ? 'late' : 'fresh', lastPublishedAt: last, runningSince: null };
  return intakeStatusV1ResponseSchema.parse({
    notices: lane,
    results: lane,
    visible: {
      openAuctionBuildId: '30001',
      roundSummaryBuildId: '30002',
      noticesThrough: last,
      resultsThrough: last
    },
    asOf: instantSecondsIso(now)
  });
}

function publicResponse(
  pathname: string,
  params: URLSearchParams,
  { scene }: WorkAccount,
  notices: () => readonly WorkNotice[]
): Response | undefined {
  const { listOpen, summarizeOpen } = auctionV1Operations;
  if (pathname === listOpen.openApiPath)
    return scene === 'down'
      ? problem(503)
      : Response.json(noticeListResponse(notices(), listOpen.querySchema.parse(queryOf(params))));
  if (pathname === summarizeOpen.openApiPath)
    return scene === 'nocount'
      ? problem(503)
      : Response.json(
          noticeSummaryResponse(notices(), summarizeOpen.querySchema.parse(queryOf(params)))
        );
  if (pathname === intakeV1Operations.getIntakeStatus.openApiPath)
    return Response.json(intakeStatus(scene === 'late'));
  if (pathname === areaMarketV1Operations.getNationalAreas.openApiPath)
    return Response.json(nationwideResponse());
  const organization = /\/organizations\/(\d+)\/(rounds|bidders)$/.exec(pathname);
  if (organization === null) return undefined;
  const [, id, kind] = organization;
  // 상세 표본의 학교다. 상세 응답기가 답한다.
  if (id === BOARD_ORGANIZATION_ID || id === NOT_ENTERED_ORGANIZATION_ID) return undefined;
  return Response.json(
    kind === 'rounds'
      ? organizationRoundsResponse(id!, params.get('floorRate') ?? undefined)
      : organizationBiddersResponse(id!)
  );
}

function privateResponse(
  pathname: string,
  params: URLSearchParams,
  account: WorkAccount,
  notices: () => readonly WorkNotice[],
  unopened: (auctionId: string) => boolean
): Response | undefined {
  const { scene } = account;
  const registered = workBusinesses(account);
  if (pathname === meV1Operations.listMyBusinesses.openApiPath) return Response.json(registered);
  if (pathname === myReadinessV1Operations.getMyReadiness.openApiPath)
    return Response.json(
      myReadinessV1ResponseSchema.parse({
        businesses: registered.businesses.map(({ businessId }) => ({
          businessId,
          firstEatObservedAt: null
        })),
        pass:
          scene === 'nopass'
            ? { state: 'none' }
            : { state: 'active', expiresOn: '2027-06-30', endingSoon: false }
      })
    );

  const all = registered.businesses.map(({ businessId, supplier }, index) => ({
    businessId,
    index,
    linked: supplier.kind === 'linked'
  }));
  const ids = params.getAll('businessId');
  const chosen = ids.length === 0 ? all : all.filter(({ businessId }) => ids.includes(businessId));
  const known = chosen.length === (ids.length === 0 ? all.length : new Set(ids).size);

  if (pathname === myBidHistorySummaryV1Operations.summarizeMyBidHistory.openApiPath) {
    if (!known) return problem(403);
    return scene === 'norecent' ? problem(503) : Response.json(bidHistoryResponse(chosen));
  }
  if (pathname === myEnteredAuctionsV1Operations.listMyEnteredAuctions.openApiPath)
    return known
      ? Response.json(
          enteredResponse(notices(), chosen, params.getAll('include').includes('amounts'))
        )
      : problem(403);
  if (pathname === myNoticeValuesV1Operations.getMyNoticeValues.openApiPath) {
    if (!known) return problem(403);
    if (scene === 'novalue') return problem(503);
    const query = myNoticeValuesV1Operations.getMyNoticeValues.querySchema.parse(queryOf(params));
    const byId = new Map(notices().map((notice) => [notice.wire.auctionAttemptId, notice]));
    const asked = query.ids.flatMap((id) => byId.get(id) ?? []);
    return Response.json(noticeValuesResponse(asked, chosen, scene === 'nopass', unopened));
  }
  if (pathname === myValueMethodWinsV1Operations.getMyValueMethodWins.openApiPath) {
    if (!known) return problem(403);
    const linked = linkedBusinesses(registered.businesses).filter(({ businessId }) =>
      chosen.some((business) => business.businessId === businessId)
    );
    return Response.json(
      methodsResponse({
        auctions:
          linked.length === 0
            ? []
            : homeSource(linked, scene === 'solo' || scene === 'varied' ? scene : 'usual'),
        businesses: linked,
        linked: scene !== 'zero',
        nameOf: () => ({ name: '가나푸드', businessId: null }),
        method: null,
        cursor: null,
        include: params.getAll('include')
      })
    );
  }
  return undefined;
}

export async function myWorkResponse(request: Request): Promise<Response | undefined> {
  const account = workAccountOf(request);
  if (account === undefined || request.method !== 'GET') return undefined;
  const { pathname, searchParams } = new URL(request.url);
  const notices = () => (account.scene === 'empty' ? [] : openWorkNotices());
  const found =
    publicResponse(pathname, searchParams, account, notices) ??
    privateResponse(pathname, searchParams, account, notices, (id) =>
      waitsForOpening(request, id)
    ) ??
    (await workDetailResponse(request, account, notices));
  if (found !== undefined && account.scene === 'slow') await Bun.sleep(SLOW_MILLISECONDS);
  return found;
}
