/** 전국 개찰 시험이 함께 쓰는 지어낸 하루다. 학교와 업체 이름은 모두 지은 것이다. */
import type { MyOpeningDayV1Response } from '@eatbid/contracts/api/v1/me';

import type { OpeningDayAuctionWire, OpeningDayV1Response } from '@/api/opening-days';

export const FIXTURE_DAY = '2026-11-23';
export const SIDO = { gyeongnam: '9048', busan: '9026' } as const;
export const GIMHAE = '8048250';

type Awarded = Extract<OpeningDayAuctionWire, { state: 'awarded' }>;
type MyRow = MyOpeningDayV1Response['rows'][number];

const points = (value: string) => ({ value, unit: 'percentage-points' as const });
const won = (amount: string) => ({ amount, currency: 'KRW' as const });

export function awarded(auctionId: string, over: Partial<Awarded> = {}): Awarded {
  return {
    auctionId,
    organizationLabel: '가온중학교',
    title: '12월 급식용 식재료 구매',
    itemLabel: '축산물',
    sidoCodeValueId: SIDO.gyeongnam,
    sigunguCodeValueId: GIMHAE,
    scheduledOpeningAt: '2026-11-23T01:00:00Z',
    baseAmount: won('10000000.00'),
    floorRate: points('90.000'),
    state: 'awarded',
    floorBaseRate: points('90.1000'),
    bidderCount: 12,
    unobservedAmountCount: 0,
    belowFloorCount: 3,
    award: { name: '(주)해들푸드', baseRate: points('90.2000') },
    ...over
  };
}

export function notice(
  auctionId: string,
  state: 'scheduled' | 'roster-pending' | 'failed',
  over: Partial<OpeningDayAuctionWire> = {}
): OpeningDayAuctionWire {
  const facts = awarded(auctionId);
  return {
    auctionId,
    organizationLabel: facts.organizationLabel,
    title: facts.title,
    itemLabel: facts.itemLabel,
    sidoCodeValueId: facts.sidoCodeValueId,
    sigunguCodeValueId: facts.sigunguCodeValueId,
    scheduledOpeningAt: facts.scheduledOpeningAt,
    baseAmount: facts.baseAmount,
    floorRate: facts.floorRate,
    ...over,
    state
  } as OpeningDayAuctionWire;
}

/** 서버처럼 그날 공고를 시도와 상태로 센다. */
function countsOf(auctions: readonly OpeningDayAuctionWire[]): OpeningDayV1Response['bySido'] {
  const sidos = [...new Set(auctions.map(({ sidoCodeValueId }) => sidoCodeValueId))];
  return sidos.map((sidoCodeValueId) => {
    const counts = { scheduled: 0, rosterPending: 0, failed: 0, awarded: 0, unknown: 0 };
    for (const auction of auctions)
      if (auction.sidoCodeValueId === sidoCodeValueId)
        counts[auction.state === 'roster-pending' ? 'rosterPending' : auction.state] += 1;
    return { sidoCodeValueId, counts };
  });
}

export function openingDay(
  auctions: readonly OpeningDayAuctionWire[],
  submitted: Readonly<Record<string, { above?: string; below?: string }>> = {}
): OpeningDayV1Response {
  return {
    day: FIXTURE_DAY,
    sidoCodeValueId: null,
    bySido: countsOf(auctions),
    regions: [
      { codeValueId: SIDO.gyeongnam, scheme: 'eat:sido', code: '48', label: '경남' },
      { codeValueId: SIDO.busan, scheme: 'eat:sido', code: '26', label: '부산' },
      { codeValueId: GIMHAE, scheme: 'eat:sigungu', code: '48250', label: '김해시' }
    ],
    auctions: [...auctions],
    submittedPoints: {
      aboveFloor: auctions.map(({ auctionId }) => submitted[auctionId]?.above ?? ''),
      belowFloor: auctions.map(({ auctionId }) => submitted[auctionId]?.below ?? '')
    },
    meta: {
      asOf: '2026-11-23T06:00:00Z',
      lineage: {},
      calculationVersion: 'fixture'
    }
  } as unknown as OpeningDayV1Response;
}

export function myRow(
  auctionId: string,
  businessId: string,
  rate: string | null,
  over: Partial<MyRow> = {}
): MyRow {
  return {
    auctionId,
    businessId,
    representative: false,
    submittedAmount: null,
    awardedAmount: null,
    rank: null,
    own: {
      value: rate === null ? null : { rate: points(rate), amount: won('9000000') },
      belowFloor: false,
      won: false
    },
    result: 'lost',
    replay: { state: 'none', reason: 'not-computed' },
    ...over
  } as unknown as MyRow;
}
