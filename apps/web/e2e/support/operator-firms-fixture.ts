/**
 * @module 책임: 운영자 업체 검색·최근 본 업체 목록·고른 업체 남기기 operation 셋과 업체 한 곳 운영 판 읽기(#1176) 하나를 재현하는
 * 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다.
 *
 * 업체와 번호는 합성이다. 실제 납품업체의 사업자등록번호와 업체 번호를 쓰지 않는다.
 */
import {
  operatorFirmSalesV1Operations,
  operatorFirmV1Operations,
  type OperatorFirmCandidate,
  type OperatorRecentFirm
} from '@eatbid/contracts/api/v1/operator';

const operations = operatorFirmV1Operations;
const firmOperation = operatorFirmSalesV1Operations.getOperatorFirm;
const FIRM_PATH_PATTERN = new RegExp(
  `^${firmOperation.openApiPath.replace('{supplierPartyId}', '([^/]+)')}$`
);

export const BROWSE_FIRM = {
  supplierPartyId: '7701',
  supplierLabel: '가나식품',
  businessNumber: '9000000016'
} as const;
export const OTHER_FIRM = {
  supplierPartyId: '7702',
  supplierLabel: '다라유통',
  businessNumber: '9000000020'
} as const;

/**
 * 최근 본 업체가 계약의 상한(열 곳)까지 찬 계정이다. 업체 막대의 칩이 많아도 줄이 바뀌며 제목·머리 줄과 겹치지 않는지 보려고 열 곳을
 * 둔다. 앞의 둘 밖의 업체는 칩으로만 쓰고 화면 자료가 없다.
 */
const FILLER_FIRM_LABELS = [
  '마바수산',
  '바사정육',
  '사아농산',
  '아자축산',
  '자차식자재',
  '차카유통',
  '카타물산',
  '타파푸드'
] as const;
const FILLER_FIRMS: readonly OperatorRecentFirm[] = FILLER_FIRM_LABELS.map(
  (supplierLabel, index) => ({
    supplierPartyId: String(7703 + index),
    supplierLabel,
    businessNumber: `90000000${String(24 + index * 8).padStart(2, '0')}`,
    viewedAt: `2026-10-21T0${7 - index}:00:00Z`
  })
);

/** 남긴 순서는 바뀐다. 고른 업체가 맨 앞에 서는지 보려면 fixture도 그 순서를 지켜야 한다. */
let recent: readonly OperatorRecentFirm[] = [
  { ...BROWSE_FIRM, viewedAt: '2026-10-21T09:00:00Z' },
  { ...OTHER_FIRM, viewedAt: '2026-10-21T08:00:00Z' },
  ...FILLER_FIRMS
];

function record(supplierPartyId: string): readonly OperatorRecentFirm[] {
  const found = recent.find((firm) => firm.supplierPartyId === supplierPartyId);
  if (found === undefined) return recent;
  recent = [
    { ...found, viewedAt: '2026-10-21T10:00:00Z' },
    ...recent.filter((firm) => firm.supplierPartyId !== supplierPartyId)
  ];
  return recent;
}

const CANDIDATES: readonly OperatorFirmCandidate[] = [
  {
    ...BROWSE_FIRM,
    lastOpenedAt: '2026-10-20T02:00:00Z',
    latestEligibilityAreas: [
      { codeValueId: '4901', code: '15653', scheme: 'eat:eligibility-area', label: '경남/김해시' }
    ]
  },
  {
    ...OTHER_FIRM,
    lastOpenedAt: '2026-10-19T02:00:00Z',
    latestEligibilityAreas: [
      { codeValueId: '4902', code: '15611', scheme: 'eat:eligibility-area', label: '경남/창원시' }
    ]
  }
];

export function operatorFirmsResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const firmMatch = request.method === 'GET' ? FIRM_PATH_PATTERN.exec(url.pathname) : null;
  if (firmMatch !== null) {
    const id = decodeURIComponent(firmMatch[1] ?? '');
    const firm = [BROWSE_FIRM, OTHER_FIRM].find((each) => each.supplierPartyId === id);
    if (firm === undefined)
      return Response.json(
        {
          type: 'https://eatbid.local/problems/not-found',
          title: 'Not Found',
          status: 404,
          code: 'NOT_FOUND',
          requestId: 'fixture-firm-not-found'
        },
        { status: 404, headers: { 'content-type': 'application/problem+json' } }
      );
    // 운영 판은 비어 있는 업체다. 우리 고객·영업 안 함 이력·전화번호·점검 사유가 없다.
    return Response.json(
      firmOperation.successResponses[200].schema.parse({
        asOf: '2026-12-20T03:00:00Z',
        firm,
        region: null,
        ourCustomers: [],
        ourCustomerCount: 0,
        decline: { changes: [] },
        phone: null,
        valueCheckReason: null
      })
    );
  }
  if (url.pathname === operations.listOperatorRecentFirms.openApiPath && request.method === 'GET')
    return Response.json(
      operations.listOperatorRecentFirms.successResponses[200].schema.parse({ firms: recent })
    );
  if (
    url.pathname.startsWith(`${operations.listOperatorRecentFirms.openApiPath}/`) &&
    request.method === 'PUT'
  ) {
    const firms = record(url.pathname.slice(url.pathname.lastIndexOf('/') + 1));
    return Response.json(
      operations.recordOperatorRecentFirm.successResponses[200].schema.parse({ firms })
    );
  }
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
