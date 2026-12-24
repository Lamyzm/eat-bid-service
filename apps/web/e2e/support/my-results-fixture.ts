/**
 * @module 책임: `내 지역 최근 낙찰`(`/results/others`)의 쪽 읽기를 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지
 * 않는다. 표본은 표시 시험과 같은 `results/__fixtures__/my-results.ts`이고, 사업장은 요청 쿠키가 고른 계정의 것이다.
 */
import {
  myAreaAwardsV1Operations,
  myAreaAwardsV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';

import { myAreaAwardsResponse } from '../../src/app/(workspace)/results/__fixtures__/my-results';
import { businessesFor } from './my-businesses-fixture';

export function myResultsFixtureResponse(request: Request): Response | undefined {
  const { pathname, searchParams } = new URL(request.url);
  const all = businessesFor(request)
    .businesses.filter((business) => business.supplier.kind === 'linked')
    .map((business) => business.businessId);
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
