/**
 * @module 책임: 지역 상세(`/analysis/areas/[id]`)가 더 읽는 operation — 조건이 걸린 요약, 달마다 숫자가 든 분포, 학교 표, 낙찰 업체 표, 지역
 * 낙찰 점 — 을 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다. 요약·분포는 세 탭 표본에 조건 칸과 달 숫자를
 * 더한 것이라 내 지역 탭이 같은 숫자를 본다.
 */
import {
  areaAwardPointsV1Operations,
  areaDistributionV1ResponseSchema,
  areaMarketV1Operations,
  areaOrganizationsV1ResponseSchema,
  areaSummaryV1ResponseSchema,
  areaWinnersV1ResponseSchema,
  awardPointsV1ResponseSchema
} from '@eatbid/contracts/api/v1/analysis';

import {
  areaAwardPointsFixture,
  areaDistributionWithMonths,
  areaOrganizationsFixture,
  areaSummaryWithConditions,
  areaWinnersFixture
} from '../../src/app/(workspace)/analysis/areas/[eligibilityAreaId]/__fixtures__/area-detail';

const areaPath = (path: string) =>
  new RegExp(`^${path.replace('{eligibilityAreaId}', '([^/]+)')}$`);
const SUMMARY = areaPath(areaMarketV1Operations.getAreaSummary.openApiPath);
const DISTRIBUTION = areaPath(areaMarketV1Operations.getAreaDistribution.openApiPath);
const ORGANIZATIONS = areaPath(areaMarketV1Operations.listAreaOrganizations.openApiPath);
const WINNERS = areaPath(areaMarketV1Operations.listAreaWinners.openApiPath);
const POINTS = areaPath(areaAwardPointsV1Operations.listAreaAwardPoints.openApiPath);

const notFound = () =>
  Response.json(
    {
      type: 'https://eatbid.local/problems/not-found',
      title: 'Not Found',
      status: 404,
      code: 'NOT_FOUND',
      requestId: 'fixture-area-not-found'
    },
    { status: 404, headers: { 'content-type': 'application/problem+json' } }
  );

function reply<T>(body: T | null, schema: { parse: (value: unknown) => unknown }): Response {
  return body === null ? notFound() : Response.json(schema.parse(body));
}

const idOf = (match: RegExpExecArray) => decodeURIComponent(match[1] ?? '');

export function areaDetailFixtureResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const period = url.searchParams.get('period') === '6m' ? '6m' : '12m';
  const { pathname } = url;
  const summary = SUMMARY.exec(pathname);
  if (summary !== null)
    return reply(
      areaSummaryWithConditions(idOf(summary), {
        period,
        floorRate: url.searchParams.get('floorRate'),
        band: url.searchParams.get('baseAmountBand')
      }),
      areaSummaryV1ResponseSchema
    );
  const distribution = DISTRIBUTION.exec(pathname);
  if (distribution !== null)
    return reply(
      areaDistributionWithMonths(idOf(distribution), period),
      areaDistributionV1ResponseSchema
    );
  const organizations = ORGANIZATIONS.exec(pathname);
  if (organizations !== null)
    return reply(
      areaOrganizationsFixture(idOf(organizations), period),
      areaOrganizationsV1ResponseSchema
    );
  const winners = WINNERS.exec(pathname);
  if (winners !== null)
    return reply(areaWinnersFixture(idOf(winners), period), areaWinnersV1ResponseSchema);
  return undefined;
}

/** 지역 낙찰 점이다. 공고 상세 응답기(양산시 점)보다 뒤에 둔다 — 공고 상세 시험이 제 표본을 받게. */
export function areaDetailPointsResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const points = POINTS.exec(url.pathname);
  if (points === null) return undefined;
  const period = url.searchParams.get('period') === '6m' ? '6m' : '12m';
  return reply(areaAwardPointsFixture(idOf(points), period), awardPointsV1ResponseSchema);
}
