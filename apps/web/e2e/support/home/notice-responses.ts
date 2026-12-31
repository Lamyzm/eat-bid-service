/**
 * 새 홈의 `오늘 넣을 공고` 칸이 읽는 조회(마감 전 공고의 목록과 요약, 최근 1년 넣은 지역과 품목, 넣은 공고, 공고마다 값이 있는지, 사업장마다의 값)에 답한다. 응답의 꼴과 셈은
 * 넣을 공고 시험의 것을 함께 쓴다.
 */
import { auctionV1Operations } from '@eatbid/contracts/api/v1/auctions';
import {
  myBidHistorySummaryV1Operations,
  myEnteredAuctionsV1Operations,
  myEnteredAuctionsV1ResponseSchema,
  myNoticeValuesV1Operations,
  myNoticeValueStatesV1Operations,
  myNoticeValueStatesV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';

import { lineage } from '../open-auction-rows';
import { waitsForOpening } from '../split-values';
import type { WorkNotice } from '../work/notices';
import { bidHistoryResponse, noticeValuesResponse, valueStateOf } from '../work/private-responses';
import { noticeListResponse, noticeSummaryResponse } from '../work/responses';
import { homeBusinesses, type HomeAccount } from './account';
import { homeNotices } from './notices';
import { rateValue } from './rows';
import { HOME_NOTICE_BUILD, HOME_NOW, type SourceAuction } from './source';

const NOW = Date.parse(HOME_NOW);
const LISTS = new Set(['eligibilityArea', 'items', 'include', 'facetAreas', 'ids', 'businessId']);

/** 배열로 받는 칸은 값이 하나여도 배열이다. */
const queryOf = (params: URLSearchParams) =>
  Object.fromEntries(
    [...new Set(params.keys())].map((key) => [
      key,
      LISTS.has(key) ? params.getAll(key) : params.get(key)!
    ])
  );

const problem = (status: 403 | 503, code: string) =>
  Response.json(
    {
      type: `https://eatbid.dev/problems/${code.toLowerCase().replaceAll('_', '-')}`,
      title: '읽을 수 없음',
      status,
      code,
      requestId: `fixture-home-notices-${status}`
    },
    { status }
  );

/** 요약과 목록은 수집 표지와 같은 공고 build를 답한다. 표지보다 앞선 번호면 홈이 표지를 읽을 때마다 다시 부른다. */
function onHomeBuild<
  Answer extends { readonly meta: { readonly openAuctionSnapshotBuild: object } }
>(answer: Answer): Answer {
  const build = { ...answer.meta.openAuctionSnapshotBuild, buildId: HOME_NOTICE_BUILD };
  return { ...answer, meta: { ...answer.meta, openAuctionSnapshotBuild: build } };
}

interface Source {
  readonly auctions: readonly SourceAuction[];
}

const listed = new Map<string, readonly WorkNotice[]>();

function noticesOf({ scene, count }: HomeAccount, { auctions }: Source): readonly WorkNotice[] {
  const key = `${count}-${scene}`;
  const notices = listed.get(key) ?? homeNotices(scene, count, auctions);
  listed.set(key, notices);
  return notices;
}

function enteredResponse(
  notices: readonly WorkNotice[],
  auctions: readonly SourceAuction[],
  chosen: ReadonlySet<string>,
  withAmounts: boolean
) {
  const open = new Set(notices.map(({ wire }) => wire.auctionAttemptId));
  return myEnteredAuctionsV1ResponseSchema.parse({
    auctions: auctions.flatMap((auction) => {
      const bids = auction.bids.filter(({ businessId }) => chosen.has(businessId));
      if (!open.has(auction.auctionId) || bids.length === 0) return [];
      return [
        {
          auctionId: auction.auctionId,
          businessIds: bids.map(({ businessId }) => businessId),
          observedAt: '2026-12-23T01:30:00Z',
          ...(withAmounts
            ? {
                amounts: bids.map(({ businessId, rate }) => ({
                  businessId,
                  ...rateValue(auction, rate)
                }))
              }
            : {})
        }
      ];
    }),
    truncated: false,
    meta: { asOf: HOME_NOW }
  });
}

export function homeNoticeResponse(
  request: Request,
  account: HomeAccount,
  source: Source
): Response | undefined {
  const { pathname, searchParams } = new URL(request.url);
  const { listOpen, summarizeOpen } = auctionV1Operations;
  const { scene } = account;
  const notices = () => noticesOf(account, source);
  // 학교 하나를 묻는 목록은 공고 상세의 `다른 공고` 창이 읽는다. 그 학교의 공고는 상세 시험의 자료가 답한다.
  if (pathname === listOpen.openApiPath && !searchParams.has('organization'))
    return scene === 'nolist'
      ? problem(503, 'DEPENDENCY_UNAVAILABLE')
      : Response.json(
          onHomeBuild(
            noticeListResponse(notices(), listOpen.querySchema.parse(queryOf(searchParams)), NOW)
          )
        );
  if (pathname === summarizeOpen.openApiPath) {
    const query = summarizeOpen.querySchema.parse(queryOf(searchParams));
    return Response.json(onHomeBuild(noticeSummaryResponse(notices(), query, NOW)));
  }

  const ids = searchParams.getAll('businessId');
  const all = homeBusinesses(account.count, scene === 'zero' ? 'zero' : 'usual').businesses.map(
    ({ businessId, supplier }, index) => ({ businessId, index, linked: supplier.kind === 'linked' })
  );
  const chosen = ids.length === 0 ? all : all.filter(({ businessId }) => ids.includes(businessId));
  const isKnown = ids.length === 0 || chosen.length === new Set(ids).size;
  const answer = (body: () => unknown) =>
    isKnown ? Response.json(body()) : problem(403, 'FORBIDDEN');
  const asked = () => {
    const byId = new Map(notices().map((notice) => [notice.wire.auctionAttemptId, notice]));
    return searchParams.getAll('ids').flatMap((id) => byId.get(id) ?? []);
  };
  const unopened = (id: string) => account.count > 1 && waitsForOpening(request, id);

  switch (pathname) {
    case myBidHistorySummaryV1Operations.summarizeMyBidHistory.openApiPath:
      return answer(() => bidHistoryResponse(chosen));
    case myEnteredAuctionsV1Operations.listMyEnteredAuctions.openApiPath:
      return answer(() =>
        enteredResponse(
          notices(),
          source.auctions,
          new Set(chosen.map(({ businessId }) => businessId)),
          searchParams.getAll('include').includes('amounts')
        )
      );
    case myNoticeValueStatesV1Operations.listMyNoticeValueStates.openApiPath:
      return answer(() =>
        myNoticeValueStatesV1ResponseSchema.parse({
          rows: asked().map((notice) => ({
            auctionId: notice.wire.auctionAttemptId,
            state: valueStateOf(notice, scene === 'nopass', unopened(notice.wire.auctionAttemptId))
          })),
          meta: {
            asOf: HOME_NOW,
            calculationVersion: 'notice-values-v1',
            openAuctionSnapshotBuild: lineage('open-auctions-v2', null)
          }
        })
      );
    case myNoticeValuesV1Operations.getMyNoticeValues.openApiPath:
      return answer(() => noticeValuesResponse(asked(), chosen, scene === 'nopass', unopened));
    default:
      return undefined;
  }
}
