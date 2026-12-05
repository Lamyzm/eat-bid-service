/**
 * @module 책임: 넣을 공고 한 장(getMyBidBoard) 하나만 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다.
 *
 * 표본은 넣을 공고 표시 테스트가 쓰는 것과 같다. 운영자가 `firm`으로 업체 하나를 둘러보면 같은 공고에 `browse`를 실어 돌려주고,
 * 모르는 업체는 404다(#251).
 */
import { myBidBoardV1Operations, myBidBoardV1ResponseSchema } from '@eatbid/contracts/api/v1/me';

import { board } from '../../src/app/(workspace)/work/__fixtures__/bid-board';
import { BROWSE_FIRM } from './operator-firms-fixture';

const operation = myBidBoardV1Operations.getMyBidBoard;

export function myBidBoardResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  if (url.pathname !== operation.openApiPath) return undefined;
  const firm = url.searchParams.get('firm');
  if (firm === null) return Response.json(myBidBoardV1ResponseSchema.parse(board));
  if (firm !== BROWSE_FIRM.supplierPartyId) {
    const problem = operation.problemResponses[404].schema.parse({
      type: 'about:blank',
      title: '업체를 찾을 수 없음',
      status: 404,
      code: 'NOT_FOUND',
      requestId: 'fixture-request-firm-404'
    });
    return Response.json(problem, { status: 404 });
  }
  return Response.json(
    myBidBoardV1ResponseSchema.parse({
      ...board,
      browse: {
        firm: BROWSE_FIRM,
        eligibilityAreas: [
          {
            codeValueId: '4901',
            code: '15653',
            scheme: 'eat:eligibility-area',
            label: '경남/김해시'
          }
        ]
      }
    })
  );
}
