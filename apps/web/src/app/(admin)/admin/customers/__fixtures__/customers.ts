/** 고객 화면 시험이 함께 쓰는 꾸민 고객 줄이다. 상호·번호·날짜는 모두 지어낸 것이다. */
import type {
  OperatorAccountPass,
  OperatorCustomerListBusiness,
  OperatorCustomerSummary
} from '@/api/operator';

type PassSummary = OperatorCustomerSummary['pass'];

/** 이용 중이고 지난번에 3달을 입금으로 받은 고객이다. 시험은 견줄 것만 바꿔 넘긴다. */
export function customerRow(
  change: Omit<Partial<OperatorCustomerSummary>, 'pass'> & {
    readonly pass?: Partial<PassSummary>;
  } = {}
): OperatorCustomerSummary {
  const { pass, ...rest } = change;
  return {
    workspaceId: '7',
    name: { kind: 'operator', text: '해들푸드' },
    createdAt: '2026-10-01T01:00:00Z',
    loginEmails: ['haedeul@example.com'],
    payerName: '홍길동',
    businessCount: 1,
    businessSlots: 3,
    businesses: [listBusiness()],
    seatAreas: [seatArea('경남/김해시')],
    sameNumberBusinessCount: 0,
    noValueBusinessCount: 0,
    isNew: false,
    monthBidCount: 12,
    pass: {
      state: 'active',
      endsAt: '2027-01-31T15:00:00Z',
      lastPass: { accountPassId: '70', months: 3, reason: 'payment', payerName: '홍길동' },
      latestEvent: null,
      ...pass
    },
    ...rest
  };
}

/** 고객이 맡은 지역 한 곳이다. 이름은 eaT가 주는 `시도/시군구` 꼴이다. */
export function seatArea(
  label: string,
  codeValueId = '4825'
): NonNullable<OperatorCustomerSummary['seatAreas']>[number] {
  return { codeValueId, scheme: 'eat:eligibility-area', code: codeValueId, label };
}

export function listBusiness(
  change: Partial<OperatorCustomerListBusiness> = {}
): OperatorCustomerListBusiness {
  return {
    registeredBusinessId: '700',
    businessNumber: '1112233330',
    registeredAt: '2026-10-01T01:00:00Z',
    label: '해들푸드',
    sameNumberCustomers: [],
    status: 'learned',
    ...change
  };
}

type PassEvent = OperatorAccountPass['events'][number];

/** 이용권 명령이 돌려주는 판이다. 가장 최근 기록과 그 기록이 가리키는 기간 한 줄만 담는다. */
export function accountPassAfter(event: Partial<PassEvent> = {}): OperatorAccountPass {
  return {
    workspaceId: '7',
    asOf: '2026-12-30T01:00:00Z',
    passes: [
      {
        accountPassId: '71',
        startsAt: '2027-01-31T15:00:00Z',
        endsAt: '2027-04-30T15:00:00Z',
        reason: 'payment',
        payerName: '홍길동',
        memo: null,
        createdAt: '2026-12-30T01:00:00Z',
        createdByPrincipalId: '1',
        canceledAt: null,
        cancelableUntil: '2027-01-06T01:00:00Z'
      }
    ],
    events: [
      {
        kind: 'extended',
        accountPassId: '71',
        occurredAt: '2026-12-30T01:00:00Z',
        actorPrincipalId: '1',
        reason: 'payment',
        payerName: '홍길동',
        memo: null,
        previousEndsAt: '2027-01-31T15:00:00Z',
        nextEndsAt: '2027-04-30T15:00:00Z',
        ...event
      }
    ]
  };
}
