/**
 * @module 책임: 심화 분석의 두 조회(참가제한지역 목록·지역 분석)만 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지
 * 않는다. 표본은 요청이 묻는 창의 달마다 합성 공고를 깐다.
 */
import { Temporal } from '@eatbid/domain';
import {
  eligibilityAreaV1Operations,
  listEligibilityAreasV1ResponseSchema
} from '@eatbid/contracts/api/v1/eligibility-areas';
import {
  areaAnalysisV1Operations,
  areaAnalysisV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';

import {
  areaAnalysisResponse,
  areasResponse
} from '../../src/app/(workspace)/floor/__fixtures__/area-analysis';

const operation = areaAnalysisV1Operations.getBusinessAreaAnalysis;
const ANALYSIS_PATH_PATTERN = new RegExp(
  `^${operation.openApiPath.replace('{businessId}', '([^/]+)')}$`
);

function monthsOf(from: string, through: string): string[] {
  const months: string[] = [];
  const last = Temporal.PlainYearMonth.from(through);
  for (
    let month = Temporal.PlainYearMonth.from(from);
    Temporal.PlainYearMonth.compare(month, last) <= 0;
    month = month.add({ months: 1 })
  )
    months.push(month.toString());
  return months;
}

export function areaAnalysisFixtureResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  if (url.pathname === eligibilityAreaV1Operations.listEligibilityAreas.openApiPath) {
    return Response.json(listEligibilityAreasV1ResponseSchema.parse(areasResponse));
  }
  const match = ANALYSIS_PATH_PATTERN.exec(url.pathname);
  if (match === null) return undefined;
  const businessId = decodeURIComponent(match[1] ?? '');
  const from = url.searchParams.get('fromMonth') ?? '2026-06';
  const through = url.searchParams.get('throughMonth') ?? '2026-11';
  const requested = url.searchParams.get('eligibilityAreaId');
  const area = areasResponse.groups
    .flatMap((group) => [group.all, ...group.parts])
    .find((candidate) => candidate.codeValueId === requested);
  const body = areaAnalysisResponse({
    months: monthsOf(from, through),
    businessId,
    ...(area === undefined ? {} : { area, chosenBy: 'request' as const })
  });
  return Response.json(areaAnalysisV1ResponseSchema.parse(body));
}
