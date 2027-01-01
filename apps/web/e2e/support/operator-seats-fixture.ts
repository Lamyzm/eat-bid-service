/**
 * @module 책임: 자리 화면(#1600)이 읽는 자리 목록, 고객 찾기, 고른 고객의 사업장 지역을 재현하는 브라우저 검증 전용 fixture 응답기다. 이 파일의 세션
 * 쿠키에만 답한다. 다른 운영자 세션에는 `operator-admin-failure-fixture.ts`가 계속 503으로 답해 오류 경계를 검사한다. 제품 코드는 import하지 않는다.
 *
 * 넣고 빼는 쓰기에는 답하지 않는다. 시험이 브라우저에서 가로채 몇 번, 누구로 나갔는지 센다. 고객 이름과 공고 수는 지어낸 것이다.
 */
import {
  operatorAccountSeatV1Operations,
  operatorBusinessAreaV1Operations,
  operatorCustomerPageSize,
  operatorCustomerV1Operations,
  type OperatorCustomerListV1Response,
  type OperatorCustomerSummary,
  type OperatorSeatsV1Response
} from '@eatbid/contracts/api/v1/operator';

import { CUSTOMER_WORKSPACE_ID } from './operator-customer-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';

export const SEATS_SESSION_COOKIE_VALUE = `${OWNER_SESSION_COOKIE_PREFIX}2-seats`;

const AS_OF = '2026-12-20T03:00:00Z';
const seatsOperation = operatorAccountSeatV1Operations.listOperatorSeats;
const customersOperation = operatorCustomerV1Operations.listOperatorCustomers;
const customerOperation = operatorCustomerV1Operations.getOperatorCustomer;
const areasOperation = operatorBusinessAreaV1Operations.getOperatorBusinessAreas;

type Occupied = OperatorSeatsV1Response['occupied'];

const areaOf = (code: string, label: string) => ({
  codeValueId: `9${code}`,
  scheme: 'eat:eligibility-area',
  code,
  label
});
const GYEONGNAM = areaOf('15000', '경남/전체');
/** 화면 높이를 채울 만큼 둔다. 창이 열릴 자리에 칸이 깔려 있어야 두 번 누르기를 제대로 본다. */
const AREAS = [
  '거제시',
  '거창군',
  '고성군',
  '김해시',
  '남해군',
  '밀양시',
  '사천시',
  '산청군',
  '양산시',
  '의령군',
  '진주시',
  '창녕군',
  '통영시',
  '하동군'
].map((name, index) => areaOf(`${15_651 + index}`, `경남/${name}`));
export const GIMHAE = AREAS[3]!;

export const SEAT_CUSTOMERS = [
  { workspaceId: '21', text: '김가람' },
  { workspaceId: '22', text: '이든' },
  { workspaceId: '23', text: '홍길동' }
] as const;

export const seatAccount = (workspaceId: string) => ({
  accountSeatId: `8${workspaceId}`,
  workspaceId,
  name: {
    kind: 'operator' as const,
    // 고르고 들어온 고객(번호 7)은 찾기 표본에 없다.
    text:
      SEAT_CUSTOMERS.find((customer) => customer.workspaceId === workspaceId)?.text ?? '검사 고객'
  },
  active: true,
  addedAt: '2026-12-18T03:00:00Z'
});

/** 처음에는 김해시 육류에 홍길동만 있다. */
export const FIRST_OCCUPIED: Occupied = [
  { areaCodeValueId: GIMHAE.codeValueId, item: '육류', accounts: [seatAccount('23')] }
];

/** 도의 공통 공고 수는 실제 서버처럼 주소의 `include`로 물은 요청에만 싣는다. */
export function seatBoard(occupied: Occupied, url: string): OperatorSeatsV1Response {
  const withWholeSido = new URL(url).searchParams.get('include') === 'whole-sido';
  return seatsOperation.successResponses[200].schema.parse({
    areaGroups: [{ sido: GYEONGNAM, areas: AREAS }],
    occupied,
    auctionCounts: {
      period: { fromKst: '2025-12-20', throughKst: '2026-12-19' },
      lineage: {
        buildId: '901',
        sourceReleaseId: '00000000-0000-4000-8000-000000000001',
        calcVersion: 'v1',
        computedAt: AS_OF,
        coverage: null,
        regionScheme: 'eat:eligibility-area'
      },
      areas: AREAS.map((area, index) => ({
        areaCodeValueId: area.codeValueId,
        auctionCount: 120 + index,
        ...(withWholeSido ? { wholeSido: { area: GYEONGNAM, auctionCount: 35 } } : {})
      }))
    },
    asOf: AS_OF
  });
}

const customerRow = (workspaceId: string, text: string): OperatorCustomerSummary => ({
  workspaceId,
  name: { kind: 'operator', text },
  createdAt: '2026-09-01T00:00:00Z',
  loginEmails: [`owner${workspaceId}@example.com`],
  payerName: null,
  businessCount: 1,
  sameNumberBusinessCount: 0,
  noValueBusinessCount: 0,
  isNew: false,
  pass: {
    state: 'active',
    endsAt: '2027-03-20T15:00:00Z',
    lastPass: null,
    latestEvent: null
  },
  monthBidCount: 0
});

export function operatorSeatsResponse(request: Request): Response | undefined {
  const cookie = request.headers.get('cookie') ?? '';
  if (!cookie.includes(`${SESSION_COOKIE_NAME}=${SEATS_SESSION_COOKIE_VALUE}`)) return undefined;
  const { pathname } = new URL(request.url);
  if (pathname === seatsOperation.openApiPath) {
    return Response.json(seatBoard(FIRST_OCCUPIED, request.url));
  }
  // 번호 7의 고객 요약은 `operator-customer-fixture.ts`가 답한다.
  for (const workspaceId of [
    CUSTOMER_WORKSPACE_ID,
    ...SEAT_CUSTOMERS.map((it) => it.workspaceId)
  ]) {
    if (pathname !== areasOperation.openApiPath.replace('{workspaceId}', workspaceId)) continue;
    return Response.json(
      areasOperation.successResponses[200].schema.parse({
        workspaceId,
        businesses: [],
        asOf: AS_OF
      })
    );
  }
  for (const { workspaceId, text } of SEAT_CUSTOMERS) {
    if (pathname !== customerOperation.openApiPath.replace('{workspaceId}', workspaceId)) continue;
    const { name, createdAt, pass } = customerRow(workspaceId, text);
    return Response.json(
      customerOperation.successResponses[200].schema.parse({
        workspaceId,
        name,
        operatorName: text,
        createdAt,
        members: [],
        businesses: [],
        pass,
        asOf: AS_OF
      })
    );
  }
  if (pathname !== customersOperation.openApiPath) return undefined;
  return Response.json(customerList(FIRST_OCCUPIED, request.url));
}

/** 이름으로 찾은 고객이다. 주소의 `state=no-area`로 물으면 어느 자리에도 들지 않은 고객만 싣는다. */
export function customerList(occupied: Occupied, url: string): OperatorCustomerListV1Response {
  const { searchParams } = new URL(url);
  const seated = new Set(
    occupied.flatMap((seat) => seat.accounts.map((account) => account.workspaceId))
  );
  const items = SEAT_CUSTOMERS.filter(
    ({ workspaceId, text }) =>
      text.includes(searchParams.get('q') ?? '') &&
      !(searchParams.get('state') === 'no-area' && seated.has(workspaceId))
  );
  const counts = {
    all: items.length,
    new: 0,
    active: items.length,
    ending: 0,
    expired: 0,
    noValue: 0
  };
  return customersOperation.successResponses[200].schema.parse({
    items: items.map(({ workspaceId, text }) => customerRow(workspaceId, text)),
    total: items.length,
    page: 1,
    pageSize: operatorCustomerPageSize,
    counts,
    asOf: AS_OF
  });
}
