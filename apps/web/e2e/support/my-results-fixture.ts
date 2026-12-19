/**
 * @module 책임: 결과 화면(R2 #925)이 읽는 셋 — 계정 장부(달·사업장·결과·쪽·`ids`), 그 바뀐 줄, 내 지역 다른 공고(쪽) — 을 재현하는 브라우저
 * 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다.
 *
 * 표본은 표시 시험과 같은 `results/__fixtures__/my-results.ts`이고, 장부는 요청 쿠키가 고른 계정(사업장 1·3·10곳)의 사업장으로 깐다.
 * 바뀐 줄은 기본으로 비어 있고, 들어옴을 보는 시험은 브라우저 요청을 `page.route`로 바꿔 build를 올린다.
 */
import {
  MY_AUCTION_LEDGER_RESULTS,
  myAreaAwardsV1Operations,
  myAreaAwardsV1ResponseSchema,
  myAuctionLedgerArrivalsV1ResponseSchema,
  myAuctionLedgerV1Operations,
  myAuctionLedgerV1ResponseSchema,
  type MyAuctionLedgerResult
} from '@eatbid/contracts/api/v1/me';

import {
  RESULTS_NOW,
  myAreaAwardsResponse,
  myLedgerResponse
} from '../../src/app/(workspace)/results/__fixtures__/my-results';
import { businessesFor } from './my-businesses-fixture';

function resultOf(text: string | null): MyAuctionLedgerResult | null {
  return MY_AUCTION_LEDGER_RESULTS.find((entry) => entry === text) ?? null;
}

export function myResultsFixtureResponse(request: Request): Response | undefined {
  const { pathname, searchParams } = new URL(request.url);
  const all = businessesFor(request)
    .businesses.filter((business) => business.supplier.kind === 'linked')
    .map((business) => business.businessId);
  if (pathname === myAuctionLedgerV1Operations.listMyAuctionLedgerArrivals.openApiPath)
    return Response.json(
      myAuctionLedgerArrivalsV1ResponseSchema.parse({
        kind: 'rows',
        ids: [],
        throughBuildId: searchParams.get('sinceBuildId') ?? '1',
        asOf: RESULTS_NOW
      })
    );
  if (pathname === myAuctionLedgerV1Operations.getMyAuctionLedger.openApiPath)
    return Response.json(
      myAuctionLedgerV1ResponseSchema.parse(
        myLedgerResponse({
          businessIds: searchParams.getAll('businessId'),
          allBusinessIds: all,
          month: searchParams.get('month'),
          result: resultOf(searchParams.get('result')),
          cursor: searchParams.get('cursor'),
          ids: searchParams.getAll('ids'),
          include: searchParams.getAll('include').includes('before-opening'),
          openingDay: searchParams.getAll('include').includes('opening-day')
        })
      )
    );
  if (pathname === myAreaAwardsV1Operations.listMyAreaAwards.openApiPath) {
    const chosen = searchParams.getAll('businessId');
    return Response.json(
      myAreaAwardsV1ResponseSchema.parse(
        myAreaAwardsResponse({
          businessIds: chosen.length === 0 ? all : chosen,
          cursor: searchParams.get('cursor')
        })
      )
    );
  }
  return undefined;
}
