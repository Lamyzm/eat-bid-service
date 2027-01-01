/**
 * @module 책임: 운영 고객 한 명 화면(고객 번호 7)이 서버에서 읽는 고객·이용권·연락처·사업장 칸 수·맡은 지역 다섯 operation을 재현하는 브라우저 검증 전용
 * fixture 응답기다(#1176). 고른 사업장의 `성적 보기`가 운영 업체 성적 자리로 가는지 보려고 업체와 이어진 사업장 하나와 이어지지 않은
 * 사업장 둘(업체를 못 찾음·같은 번호 고객 있음)을 둔다. 칸은 둘이라 나중에 등록한 셋째가 칸을 넘는다(#1445). 제품 코드는 import하지 않는다.
 *
 * 고객 번호 7만 답한다. 다른 번호는 읽기가 끊긴 경우를 검사하는 `operator-admin-failure-fixture.ts`가 계속 맡는다.
 * 업체와 번호는 합성이다. 실제 납품업체의 사업자등록번호를 쓰지 않는다.
 */
import {
  operatorAccountPassV1Operations,
  operatorAccountSeatV1Operations,
  operatorBusinessSlotsV1Operations,
  operatorCustomerV1Operations
} from '@eatbid/contracts/api/v1/operator';

import { BROWSE_FIRM } from './operator-firms-fixture';

export const CUSTOMER_WORKSPACE_ID = '7';

const PASS_ENDS_AT = '2027-03-20T15:00:00Z';
const AS_OF = '2026-12-20T03:00:00Z';

const customerOperation = operatorCustomerV1Operations.getOperatorCustomer;
const contactPhoneOperation = operatorCustomerV1Operations.getOperatorCustomerContactPhone;
const passOperation = operatorAccountPassV1Operations.getOperatorAccountPass;
const slotsOperation = operatorBusinessSlotsV1Operations.getOperatorBusinessSlots;
const seatsOperation = operatorAccountSeatV1Operations.getOperatorAccountSeats;

function pathOf(openApiPath: string): string {
  return openApiPath.replace('{workspaceId}', CUSTOMER_WORKSPACE_ID);
}

const PASS_SUMMARY = {
  state: 'active',
  endsAt: PASS_ENDS_AT,
  lastPass: { accountPassId: '71', months: 3, reason: 'payment', payerName: '검사 입금자' },
  latestEvent: null
} as const;

export function operatorCustomerResponse(request: Request): Response | undefined {
  if (request.method !== 'GET') return undefined;
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === pathOf(customerOperation.openApiPath))
    return Response.json(
      customerOperation.successResponses[200].schema.parse({
        workspaceId: CUSTOMER_WORKSPACE_ID,
        name: { kind: 'operator', text: '검사 고객' },
        operatorName: '검사 고객',
        createdAt: '2026-09-01T00:00:00Z',
        members: [{ email: 'owner@example.com', joinedAt: '2026-09-01T00:00:00Z' }],
        businesses: [
          {
            registeredBusinessId: '701',
            businessNumber: BROWSE_FIRM.businessNumber,
            registeredAt: '2026-09-01T00:00:00Z',
            label: BROWSE_FIRM.supplierLabel,
            supplierPartyId: BROWSE_FIRM.supplierPartyId,
            learned: true,
            sameNumberWorkspaceIds: [],
            monthBidCount: 3,
            status: 'learned'
          },
          {
            registeredBusinessId: '702',
            businessNumber: '9000000035',
            registeredAt: '2026-09-02T00:00:00Z',
            label: null,
            supplierPartyId: null,
            learned: false,
            sameNumberWorkspaceIds: [],
            monthBidCount: 0,
            status: 'unobserved'
          },
          // 칸을 넘은 사업장이다. 긴 상호와 `초과`, 같은 번호 고객 둘이 겹쳐도 칸이 옆으로 넘치지 않는지 본다.
          {
            registeredBusinessId: '703',
            businessNumber: '9000000511',
            registeredAt: '2026-09-03T00:00:00Z',
            label: '대성식자재유통센터',
            supplierPartyId: null,
            learned: false,
            sameNumberWorkspaceIds: ['9', '12'],
            // 서버는 물은 화면에만 이름을 싣는다. 화면이 묻지 않으면 번호로 보여 시험이 진다.
            ...(searchParams.get('include') === 'same-number-customers'
              ? {
                  sameNumberCustomers: [
                    { workspaceId: '9', operatorName: '김가온' },
                    { workspaceId: '12', operatorName: null }
                  ]
                }
              : {}),
            monthBidCount: 12,
            status: 'same-number'
          }
        ],
        pass: PASS_SUMMARY,
        asOf: AS_OF
      })
    );
  if (pathname === pathOf(contactPhoneOperation.openApiPath))
    return Response.json(
      contactPhoneOperation.successResponses[200].schema.parse({
        phoneNumber: '010-0000-0000',
        // 서버는 물은 화면에만 이름을 싣는다. 화면이 묻지 않으면 이름이 안 보여 시험이 진다.
        ...(searchParams.get('include') === 'contact-name' ? { contactName: '홍길동' } : {})
      })
    );
  if (pathname === pathOf(passOperation.openApiPath))
    return Response.json(
      passOperation.successResponses[200].schema.parse({
        workspaceId: CUSTOMER_WORKSPACE_ID,
        passes: [
          {
            accountPassId: '71',
            startsAt: '2026-12-20T15:00:00Z',
            endsAt: PASS_ENDS_AT,
            reason: 'payment',
            payerName: '검사 입금자',
            memo: null,
            createdAt: '2026-12-20T03:00:00Z',
            createdByPrincipalId: '1',
            canceledAt: null,
            cancelableUntil: null
          }
        ],
        events: [],
        asOf: AS_OF
      })
    );
  if (pathname === pathOf(slotsOperation.openApiPath))
    return Response.json(
      slotsOperation.successResponses[200].schema.parse({
        workspaceId: CUSTOMER_WORKSPACE_ID,
        slots: 2,
        activeBusinessCount: 3,
        changes: [
          {
            slots: 2,
            previousSlots: null,
            changedAt: '2026-12-20T03:00:00Z',
            actorPrincipalId: '1'
          }
        ],
        asOf: AS_OF
      })
    );
  if (pathname === pathOf(seatsOperation.openApiPath))
    return Response.json(
      seatsOperation.successResponses[200].schema.parse({
        workspaceId: CUSTOMER_WORKSPACE_ID,
        seats: ['육류', '가금류'].map((item, index) => ({
          accountSeatId: `${81 + index}`,
          area: {
            codeValueId: '915653',
            scheme: 'eat:eligibility-area',
            code: '15653',
            label: '경남/김해시'
          },
          item,
          addedAt: '2026-12-20T03:00:00Z',
          addedByPrincipalId: '1',
          otherAccounts: []
        })),
        changes: [],
        changesTruncated: false,
        asOf: AS_OF
      })
    );
  return undefined;
}
