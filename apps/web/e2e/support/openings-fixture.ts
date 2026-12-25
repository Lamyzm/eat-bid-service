/**
 * @module 책임: 전국 개찰(`/openings`, #1453)이 읽는 여섯 조회를 재현하는 브라우저 검증 전용 fixture 응답기다. 새 홈과 같은 `fixture-home-` 계정에
 * 답한다. 제품 코드는 import하지 않는다.
 */
import {
  auctionRostersV1Operations,
  type AuctionRostersV1Response
} from '@eatbid/contracts/api/v1/auctions';
import { myOpeningDayV1Operations } from '@eatbid/contracts/api/v1/me';
import { openingDayV1Operations } from '@eatbid/contracts/api/v1/opening-days';

import { homeAccountOf, homeBusinesses, type HomeAccount } from './home/account';
import { plannedDayOf, type MySupplier } from './openings/notices';
import { openingRosterResponse } from './openings/roster';
import {
  myOpeningDayResponse,
  myOpeningDaysResponse,
  openingDayResponse,
  openingDaysResponse,
  openingRostersResponse
} from './openings/responses';

export function openingSuppliers({ count, scene }: HomeAccount): readonly MySupplier[] {
  return homeBusinesses(count, scene).businesses.flatMap(
    ({ businessId, supplier, supplierLabel }) =>
      supplier.kind === 'linked'
        ? [{ businessId, supplierPartyId: supplier.supplierPartyId, name: supplierLabel ?? '' }]
        : []
  );
}

/** `/opening-days/{day}` 꼴의 마지막 조각이다. */
function dayIn(pathname: string, openApiPath: string): string | null {
  const head = openApiPath.replace('{day}', '');
  return pathname.startsWith(head) ? pathname.slice(head.length) : null;
}

export function openingsResponse(request: Request): Response | undefined {
  const account = homeAccountOf(request);
  if (account === undefined || request.method !== 'GET') return undefined;
  const { pathname, searchParams } = new URL(request.url);
  const mine = openingSuppliers(account);
  const { listOpeningDays, getOpeningDay } = openingDayV1Operations;
  const { listMyOpeningDays, getMyOpeningDay } = myOpeningDayV1Operations;

  if (pathname === listOpeningDays.openApiPath)
    return Response.json(
      listOpeningDays.successResponses[200].schema.parse(openingDaysResponse(mine))
    );
  if (pathname === listMyOpeningDays.openApiPath) {
    const asked = searchParams.getAll('businessId');
    const known = homeBusinesses(account.count).businesses.map(({ businessId }) => businessId);
    if (asked.some((id) => !known.includes(id))) return forbidden();
    return Response.json(
      listMyOpeningDays.successResponses[200].schema.parse(myOpeningDaysResponse(mine, asked))
    );
  }
  const day = dayIn(pathname, getOpeningDay.openApiPath);
  if (day !== null)
    return Response.json(
      getOpeningDay.successResponses[200].schema.parse(
        openingDayResponse(day, searchParams.get('sido'), mine)
      )
    );
  const myDay = dayIn(pathname, getMyOpeningDay.openApiPath);
  if (myDay !== null)
    return Response.json(
      getMyOpeningDay.successResponses[200].schema.parse(myOpeningDayResponse(myDay, mine))
    );
  return openingRosterResponse(request, mine) ?? rostersResponse(pathname, searchParams, mine);
}

/** 이 화면의 공고만 답한다. 다른 화면의 명단은 그 화면의 응답기에 넘긴다. */
function rostersResponse(
  pathname: string,
  searchParams: URLSearchParams,
  mine: readonly MySupplier[]
): Response | undefined {
  const { listAuctionRosters } = auctionRostersV1Operations;
  const ids = searchParams.getAll('ids');
  if (pathname !== listAuctionRosters.openApiPath) return undefined;
  if (ids.length === 0 || ids.some((id) => plannedDayOf(id) === undefined)) return undefined;
  const response: AuctionRostersV1Response = openingRostersResponse(ids, mine);
  return Response.json(listAuctionRosters.successResponses[200].schema.parse(response));
}

const forbidden = () =>
  Response.json(
    {
      type: 'https://eatbid.dev/problems/forbidden',
      title: '접근할 수 없음',
      status: 403,
      code: 'FORBIDDEN',
      requestId: 'fixture-openings-403'
    },
    { status: 403 }
  );
