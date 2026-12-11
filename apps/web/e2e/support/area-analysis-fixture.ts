/**
 * @module 책임: 심화 분석 조회 하나만 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지
 * 않는다. 표본은 요청이 묻는 창의 달마다 합성 공고를 깐다. 창원시는 금액 자리를 빼고 넣은 9%대 내 값 하나를 더해 축 밖 점을
 * 재현한다(#788 운영 동원축산·양산시).
 */
import { Temporal } from '@eatbid/domain';
import {
  areaAnalysisV1Operations,
  areaAnalysisV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';

import {
  CHANGWON,
  SUBMITTED_AREAS,
  areaAnalysisResponse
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
  const match = ANALYSIS_PATH_PATTERN.exec(url.pathname);
  if (match === null) return undefined;
  const businessId = decodeURIComponent(match[1] ?? '');
  const from = url.searchParams.get('fromMonth') ?? '2026-06';
  const through = url.searchParams.get('throughMonth') ?? '2026-11';
  const requested = url.searchParams.get('eligibilityAreaId');
  const area = SUBMITTED_AREAS.find((candidate) => candidate.codeValueId === requested);
  const body = areaAnalysisResponse({
    months: monthsOf(from, through),
    businessId,
    ...(area === undefined ? {} : { area, chosenBy: 'request' as const })
  });
  if (area?.codeValueId === CHANGWON.codeValueId) {
    const row = body.rows.find((candidate) => candidate.own !== null && !candidate.own.belowFloor);
    if (row?.own != null)
      row.own = {
        ...row.own,
        value: { ...row.own.value!, rate: { value: '9.1260', unit: 'percentage-points' } },
        belowFloor: true,
        won: false
      };
  }
  return Response.json(areaAnalysisV1ResponseSchema.parse(body));
}
