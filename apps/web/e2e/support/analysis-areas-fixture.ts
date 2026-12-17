/**
 * @module 책임: 심화 분석 내 지역·전국 탭이 읽는 다섯 operation(전국·지역 요약·분포·내 지역·내 성적)을 재현하는 브라우저 검증 전용 fixture
 * 응답기다. 제품 코드는 import하지 않는다. 계정 사업장 id는 등록 사업장 fixture(`my-businesses-fixture.ts`)와 같은 규칙으로 쿠키에서 정한다 —
 * 사업장 1곳·3곳·10곳 계정이 서로 다른 지역 수·사업장 수를 받는다.
 */
import {
  areaDistributionV1ResponseSchema,
  areaMarketV1Operations,
  areaSummaryV1ResponseSchema,
  nationalAreasV1ResponseSchema
} from '@eatbid/contracts/api/v1/analysis';
import {
  myAreaRecordV1ResponseSchema,
  myAreasOverviewV1ResponseSchema,
  myAreasV1Operations
} from '@eatbid/contracts/api/v1/me';

import {
  areaDistributionFixture,
  areaSummaryFixture,
  myAreaRecordFixture,
  myAreasOverviewFixture,
  nationalAreasFixture
} from '../../src/app/(workspace)/analysis/(tabs)/__fixtures__/areas';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';

const areaPath = (path: string) =>
  new RegExp(`^${path.replace('{eligibilityAreaId}', '([^/]+)')}$`);
const SUMMARY = areaPath(areaMarketV1Operations.getAreaSummary.openApiPath);
const DISTRIBUTION = areaPath(areaMarketV1Operations.getAreaDistribution.openApiPath);
const RECORD = areaPath(myAreasV1Operations.getMyAreaRecord.openApiPath);

/** 등록 사업장 fixture와 같은 id다: 사업장 10곳은 101~110, 그 밖의 N곳은 20부터, 쿠키가 없으면 7·8. */
export function businessIdsOf(request: Request): string[] {
  const owner = new RegExp(`${SESSION_COOKIE_NAME}=${OWNER_SESSION_COOKIE_PREFIX}(\\d+)`).exec(
    request.headers.get('cookie') ?? ''
  );
  if (owner === null) return ['7', '8'];
  const count = Number(owner[1]);
  if (count === 10) return Array.from({ length: 10 }, (_unused, index) => String(101 + index));
  return Array.from({ length: Math.min(count, 5) }, (_unused, index) => String(20 + index));
}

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

export function analysisAreasFixtureResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const period = url.searchParams.get('period') === '6m' ? '6m' : '12m';
  const { pathname } = url;
  if (pathname === areaMarketV1Operations.getNationalAreas.openApiPath)
    return Response.json(nationalAreasV1ResponseSchema.parse(nationalAreasFixture(period)));
  if (pathname === myAreasV1Operations.getMyAreasOverview.openApiPath)
    return Response.json(
      myAreasOverviewV1ResponseSchema.parse(myAreasOverviewFixture(businessIdsOf(request), period))
    );
  const summary = SUMMARY.exec(pathname);
  if (summary !== null) {
    const body = areaSummaryFixture(decodeURIComponent(summary[1] ?? ''), period);
    return body === null ? notFound() : Response.json(areaSummaryV1ResponseSchema.parse(body));
  }
  const distribution = DISTRIBUTION.exec(pathname);
  if (distribution !== null) {
    const body = areaDistributionFixture(decodeURIComponent(distribution[1] ?? ''), period);
    return body === null ? notFound() : Response.json(areaDistributionV1ResponseSchema.parse(body));
  }
  const record = RECORD.exec(pathname);
  if (record !== null) {
    const body = myAreaRecordFixture(
      decodeURIComponent(record[1] ?? ''),
      businessIdsOf(request),
      period
    );
    return body === null ? notFound() : Response.json(myAreaRecordV1ResponseSchema.parse(body));
  }
  return undefined;
}
