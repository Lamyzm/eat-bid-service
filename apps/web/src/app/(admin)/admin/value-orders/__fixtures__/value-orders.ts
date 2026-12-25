/** 값 배정 화면 시험이 함께 쓰는 지어낸 달 집계와 공고다. 이름·번호·금액은 모두 합성이다. */
import type {
  OperatorValueOrderArea,
  OperatorValueOrderAssignment,
  OperatorValueOrderBoardV1Response,
  OperatorValueOrderBusiness,
  OperatorValueOrderNotice
} from '@/api/operator';

type Area = NonNullable<OperatorValueOrderArea['area']>;

export function area(codeValueId: string, label: string | null): Area {
  return { codeValueId, scheme: 'eat:eligibility-area', code: `X${codeValueId}`, label };
}

export function rate(value: string) {
  return { unit: 'percentage-points' as const, value };
}

export function won(amount: string) {
  return { amount, currency: 'KRW' as const };
}

export const expectation = {
  comparedCount: 4,
  missingCount: 0,
  winRatio: '0.0200',
  firstWinRatio: '0.0250',
  changePercent: -20
};

export function business(
  overrides: Partial<OperatorValueOrderBusiness> = {}
): OperatorValueOrderBusiness {
  return {
    registeredBusinessId: '11',
    businessNumber: '1000000014',
    label: '가나푸드',
    customer: { workspaceId: '1', name: { kind: 'operator', text: '고객 가' } },
    mainArea: area('101', '가람시'),
    otherAreaCount: 0,
    noticeCount: 4,
    orders: { first: 1, second: 2, thirdOrLater: 1 },
    expectation,
    wonCount: 0,
    ...overrides
  };
}

export function areaRow(overrides: Partial<OperatorValueOrderArea> = {}): OperatorValueOrderArea {
  return {
    area: area('101', '가람시'),
    businessCount: 2,
    noticeCount: 5,
    assignmentCount: 12,
    maxBusinessesPerNotice: 3,
    orders: { first: 5, second: 4, thirdOrLater: 3 },
    expectation,
    multipleCustomerAuctionCount: 1,
    ...overrides
  };
}

export function board(
  overrides: Partial<OperatorValueOrderBoardV1Response> = {}
): OperatorValueOrderBoardV1Response {
  return {
    asOf: '2026-12-25T03:00:00Z',
    month: '2026-12',
    firstMonth: '2026-11',
    ruleVersions: ['next-value-v1'],
    summary: {
      noticeCount: 5,
      multipleBusinessNoticeCount: 3,
      mostOftenLater: {
        registeredBusinessId: '11',
        businessNumber: '1000000014',
        label: '가나푸드',
        noticeCount: 4,
        laterCount: 3
      }
    },
    businesses: [business()],
    areas: [areaRow()],
    ...overrides
  };
}

export const emptySummary = {
  noticeCount: 0,
  multipleBusinessNoticeCount: 0,
  mostOftenLater: null
} as const;

export function assignment(
  overrides: Partial<OperatorValueOrderAssignment> = {}
): OperatorValueOrderAssignment {
  return {
    registeredBusinessId: '11',
    businessNumber: '1000000014',
    label: '가나푸드',
    mainArea: area('101', '가람시'),
    sequence: 1,
    firstAssignedAt: '2026-12-20T01:00:00Z',
    value: { rate: rate('89.500'), amount: won('895000.00') },
    earlierAmounts: [],
    expectedWinRatio: '0.0231',
    firstExpectedWinRatio: '0.0231',
    changePercent: 0,
    expectedRoundCount: 40,
    result: 'pending',
    bid: null,
    ...overrides
  };
}

export function notice(
  overrides: Partial<OperatorValueOrderNotice> = {}
): OperatorValueOrderNotice {
  return {
    customer: { workspaceId: '1', name: { kind: 'operator', text: '고객 가' } },
    auctionAttemptId: '901',
    organizationLabel: '시험학교',
    itemLabel: '김치류',
    areas: [area('101', '가람시')],
    baseAmount: won('1000000.00'),
    firstAssignedAt: '2026-12-20T01:00:00Z',
    openedAt: null,
    largestChangePercent: null,
    result: { state: 'pending' },
    floor: null,
    assignments: [assignment()],
    ...overrides
  };
}
