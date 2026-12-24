/**
 * @module 책임: 머리 찾기(`search`, #938)를 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다. `김해`는 지역 하나와
 * 학교 다섯(첫째가 학교 상세 fixture의 42), 숫자 여섯 자리는 열린 공고 하나, 그 밖은 빈 묶음을 낸다. `include=firms`면 업체 묶음을
 * 더한다(#1005, `가람`은 다섯 줄·전체 열두 곳).
 */
import { headSearchV1ResponseSchema, searchV1Operations } from '@eatbid/contracts/api/v1/search';

import { headSearchFirms } from './firm-fixture';

const AS_OF = '2026-12-16T09:00:00Z';
const area = {
  codeValueId: '7651',
  code: '15653',
  scheme: 'eat:eligibility-area',
  label: '경남/김해시'
};
const location = {
  codeValueId: '812',
  code: '48250',
  scheme: 'eat:auction-location-sigungu',
  label: '경남/김해시'
};

function responseFor(q: string) {
  const empty = { areas: [], organizations: [], auctions: [], meta: { asOf: AS_OF } };
  if (q.includes('김해')) {
    const schools = [
      '김해가온초등학교',
      '김해해들초등학교',
      '김해나래초등학교',
      '김해다솜초등학교',
      '김해가온중학교'
    ];
    return {
      ...empty,
      areas: [area],
      organizations: schools.map((name, index) => ({
        organizationId: String(42 + index * 100),
        name,
        area: location
      }))
    };
  }
  if (/[0-9]{6}/u.test(q)) {
    return {
      ...empty,
      auctions: [
        {
          auctionId: '900123',
          displayBidNumber: 'E261215-123456-0',
          title: '2027년 1월 식자재 구매',
          organizationName: '김해해들초등학교',
          deadlineAt: '2026-12-18T01:00:00Z',
          openedAt: '2026-12-18T02:00:00Z'
        }
      ]
    };
  }
  return empty;
}

export function headSearchResponse(request: Request): Response | null {
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.pathname !== searchV1Operations.search.openApiPath)
    return null;
  const q = url.searchParams.get('q') ?? '';
  // `가람없는곳`처럼 덧붙인 글은 아무 데도 맞지 않는다. 다시 찾기(`‘가람’으로 다시 찾기`)를 보는 자리다.
  const asked = q.includes('없는곳') ? '없는곳' : q;
  const body = responseFor(asked);
  return Response.json(
    headSearchV1ResponseSchema.parse(
      url.searchParams.get('include') === 'firms'
        ? { ...body, firms: headSearchFirms(asked) }
        : body
    )
  );
}
