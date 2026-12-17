/** 업체 상세 시험이 함께 쓰는 합성 응답이다. 실제 업체·학교가 아니다. */
import type { FirmBidRowWire, FirmProfileReadyWire } from '@eatbid/contracts/api/v1/firms';

const rate = (value: string) => ({ value, unit: 'percentage-points' as const });
const method = { codeValueId: '31', code: '01', scheme: 'eat:award-method', label: '최저가' };
const lineage = {
  buildId: '5285',
  sourceReleaseId: null,
  calcVersion: 'firm-round-v1',
  computedAt: '2026-12-11T11:40:00Z',
  coverage: 'complete' as const,
  regionScheme: null
};

export const profile: FirmProfileReadyWire = {
  state: 'ready',
  firm: {
    supplierPartyId: '3234',
    name: '가람축산',
    previousNames: [{ name: '가람식품', lastSeenAt: '2025-03-01T00:00:00Z' }],
    mainArea: {
      codeValueId: '7651',
      code: '15653',
      scheme: 'eat:eligibility-area',
      label: '경남/양산시'
    },
    lastBidAt: '2026-11-25T01:00:00Z'
  },
  scope: { period: '12m', awardMethod: method, floorRate: rate('88.000'), widened: false },
  bundles: [
    { awardMethod: method, floorRate: rate('88.000'), auctionCount: 249 },
    { awardMethod: method, floorRate: rate('90.000'), auctionCount: 63 },
    { awardMethod: null, floorRate: null, auctionCount: 4 }
  ],
  summary: {
    auctionCount: 249,
    results: { awarded: 3, aboveFloor: 135, belowFloor: 111, notAwarded: 0, unknown: 0 },
    wonBidRate: { median: rate('88.0310'), sampleCount: 3 },
    participants: { median: 66, sampleCount: 249 }
  },
  months: [
    { month: '2025-12', auctionCount: 0, wonCount: 0 },
    { month: '2026-01', auctionCount: 34, wonCount: 1 },
    { month: '2026-02', auctionCount: 49, wonCount: 2 }
  ],
  items: {
    observedFromMonth: '2026-09',
    sampleCount: 131,
    rows: [
      { item: null, auctionCount: 49 },
      {
        item: { codeValueId: '91', code: 'A', scheme: 'eat:item', label: '농산물' },
        auctionCount: 81
      }
    ]
  },
  topOrganizations: [
    {
      organization: { organizationId: '41', name: '가람초등학교', type: 'school' },
      auctionCount: 7,
      wonCount: 0
    }
  ],
  topWinners: [
    { supplierPartyId: '9001', name: '나래유통', auctionCount: 10 },
    { supplierPartyId: '9002', name: '다솜푸드', auctionCount: 8 }
  ],
  meta: {
    asOf: '2026-12-16T09:00:00Z',
    window: { fromMonth: '2025-12', throughMonth: '2026-11' },
    lineage,
    mainAreaLineage: lineage
  }
};

export function bid(
  id: number,
  overrides: Partial<FirmBidRowWire> & { readonly value?: string } = {}
): FirmBidRowWire {
  const { value = '88.0310', ...rest } = overrides;
  return {
    auctionId: String(id),
    openedAt: '2026-11-25T01:00:00Z',
    organization: { organizationId: '41', name: '가람초등학교', type: 'school' },
    awardMethod: method,
    floorRate: rate('88.000'),
    item: null,
    rosterSize: 70,
    submissionCount: 64,
    bidRate: rate(value),
    dayFloorBidRate: rate('87.3560'),
    awardedBidRate: rate('87.3690'),
    result: 'above-floor',
    winner: { supplierPartyId: '9001', name: '나래유통' },
    ...rest
  };
}

export { rate };
