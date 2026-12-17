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

import { myAreaRecordV1ResponseSchema, myAreasV1Operations } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { myAreaRecordFixture } from '../../src/app/(workspace)/analysis/(tabs)/__fixtures__/areas';
import {
  areaAwardPointsFixture,
  areaDistributionWithMonths,
  areaOrganizationsFixture,
  areaSummaryWithConditions,
  areaWinnersFixture,
  seeded
} from '../../src/app/(workspace)/analysis/areas/[eligibilityAreaId]/__fixtures__/area-detail';
import { businessIdsOf } from './analysis-areas-fixture';

const areaPath = (path: string) =>
  new RegExp(`^${path.replace('{eligibilityAreaId}', '([^/]+)')}$`);
const SUMMARY = areaPath(areaMarketV1Operations.getAreaSummary.openApiPath);
const DISTRIBUTION = areaPath(areaMarketV1Operations.getAreaDistribution.openApiPath);
const ORGANIZATIONS = areaPath(areaMarketV1Operations.listAreaOrganizations.openApiPath);
const WINNERS = areaPath(areaMarketV1Operations.listAreaWinners.openApiPath);
const POINTS = areaPath(areaAwardPointsV1Operations.listAreaAwardPoints.openApiPath);
const RECORD = areaPath(myAreasV1Operations.getMyAreaRecord.openApiPath);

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

/**
 * 세 탭의 내 성적 표본은 넣은 날이 11월에 몰려 있어 지역 상세 점 그림에서 내 점이 한 달에 뭉친다. 같은 줄 수·낙찰 표지를 두고 넣은 날을
 * 기간 안 여러 달로 흩고, 값은 하한선 바로 위에 몰리되 몇은 하한미달인 꼴로 바꾼다.
 */
function spreadRecord(id: string, businessIds: readonly string[], period: '12m' | '6m') {
  const base = myAreaRecordFixture(id, businessIds, period);
  if (base === null) return null;
  const start = Temporal.Instant.from(
    period === '12m' ? '2025-11-25T01:00:00Z' : '2026-05-25T01:00:00Z'
  );
  const days = period === '12m' ? 364 : 182;
  return {
    ...base,
    rows: base.rows.map((row, rowIndex) => ({
      ...row,
      bids: row.bids.map((bid, index) => {
        const seed = rowIndex * 1000 + index;
        const gap =
          seeded(seed * 5 + 3) < 0.2 ? -0.01 - seeded(seed) * 0.05 : seeded(seed * 5 + 4) * 0.12;
        return {
          ...bid,
          openedAt: start.add({ hours: Math.floor(seeded(seed * 5 + 1) * days) * 24 }).toString(),
          aboveFloorPp:
            bid.aboveFloorPp === null
              ? null
              : { value: gap.toFixed(4), unit: 'percentage-points' as const }
        };
      })
    }))
  };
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
  const record = RECORD.exec(pathname);
  if (record !== null)
    return reply(
      spreadRecord(idOf(record), businessIdsOf(request), period),
      myAreaRecordV1ResponseSchema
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
