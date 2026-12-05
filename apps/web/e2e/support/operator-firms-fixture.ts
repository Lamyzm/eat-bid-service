/**
 * @module 책임: 운영자 업체 검색·최근 본 업체 목록·고른 업체 남기기 operation 셋만 재현하는 브라우저 검증 전용 fixture 응답기다.
 * 제품 코드는 import하지 않는다.
 *
 * 업체와 번호는 합성이다. 실제 납품업체의 사업자등록번호와 업체 번호를 쓰지 않는다.
 */
import {
  operatorFirmV1Operations,
  type OperatorFirmCandidate,
  type OperatorRecentFirm
} from '@eatbid/contracts/api/v1/operator';

const operations = operatorFirmV1Operations;

export const BROWSE_FIRM = {
  supplierPartyId: '7701',
  supplierLabel: '가나식품',
  businessNumber: '9000000016'
} as const;
const OTHER_FIRM = {
  supplierPartyId: '7702',
  supplierLabel: '다라유통',
  businessNumber: '9000000024'
} as const;

const RECENT: readonly OperatorRecentFirm[] = [
  { ...BROWSE_FIRM, viewedAt: '2026-10-21T09:00:00Z' },
  { ...OTHER_FIRM, viewedAt: '2026-10-21T08:00:00Z' }
];

const CANDIDATES: readonly OperatorFirmCandidate[] = [
  {
    ...BROWSE_FIRM,
    lastOpenedAt: '2026-10-20T02:00:00Z',
    latestEligibilityAreas: [
      { codeValueId: '4901', code: '15653', scheme: 'eat:eligibility-area', label: '경남/김해시' }
    ]
  }
];

export function operatorFirmsResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  if (url.pathname === operations.listOperatorRecentFirms.openApiPath && request.method === 'GET')
    return Response.json(
      operations.listOperatorRecentFirms.successResponses[200].schema.parse({ firms: RECENT })
    );
  if (
    url.pathname.startsWith(`${operations.listOperatorRecentFirms.openApiPath}/`) &&
    request.method === 'PUT'
  )
    return Response.json(
      operations.recordOperatorRecentFirm.successResponses[200].schema.parse({ firms: RECENT })
    );
  if (url.pathname === operations.searchOperatorFirms.openApiPath) {
    const q = url.searchParams.get('q') ?? '';
    const firms = CANDIDATES.filter(
      (firm) => firm.supplierLabel?.includes(q) || firm.businessNumber?.startsWith(q)
    );
    return Response.json(
      operations.searchOperatorFirms.successResponses[200].schema.parse({ firms })
    );
  }
  return undefined;
}
