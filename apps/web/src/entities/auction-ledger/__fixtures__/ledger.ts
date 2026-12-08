// 결과·학교 화면 시험이 함께 쓰는 장부 표본이다. 숫자는 합성 값이며 실측이 아니다.
import type { AuctionLedgerRowWire, AuctionLedgerV1Response } from '@eatbid/contracts/api/v1/me';

const pct = (value: string) => ({ value, unit: 'percentage-points' as const });
const won = (amount: string) => ({ amount, currency: 'KRW' as const });
export const ledgerValue = (rate: string, amount = '1000000.00') => ({
  rate: pct(rate),
  amount: won(amount)
});

export interface RowInput {
  readonly auctionId?: string;
  readonly businessId?: string;
  readonly openedAt?: string;
  readonly openedMonth?: string;
  readonly label?: string | null;
  readonly title?: string | null;
  readonly floor?: string | null;
  readonly outcome?: AuctionLedgerRowWire['outcome'];
  readonly own?: AuctionLedgerRowWire['own'];
  readonly eatbid?: AuctionLedgerRowWire['eatbid'];
}

/** 기본은 하한 89.100, 낙찰 89.400, 내 값 89.600(하한 위), eatbid 값 89.300(낙찰 자리)인 12월 공고 한 줄이다. */
export function ledgerRow(input: RowInput = {}): AuctionLedgerRowWire {
  return {
    auctionId: input.auctionId ?? '1',
    businessId: input.businessId ?? '3',
    openedAt: input.openedAt ?? '2026-12-04T02:00:00Z',
    openedMonth: input.openedMonth ?? '2026-12',
    organization: {
      organizationId: '41',
      label: input.label === undefined ? '칠산초등학교' : input.label
    },
    displayBidNo: null,
    title: input.title === undefined ? '12월 축산물 구매' : input.title,
    baseAmount: won('1000000.00'),
    floorRate: pct('90.000'),
    floor: input.floor === null ? null : ledgerValue(input.floor ?? '89.1000'),
    bidderCount: 40,
    outcome: input.outcome ?? { state: 'awarded', winning: ledgerValue('89.4000') },
    own:
      input.own === undefined
        ? { value: ledgerValue('89.6000'), belowFloor: false, won: false }
        : input.own,
    eatbid: input.eatbid ?? {
      state: 'value',
      value: ledgerValue('89.3000'),
      modelVersion: '207040fa1412'
    }
  };
}

export function ledgerResponse(
  rows: readonly AuctionLedgerRowWire[],
  businessId = '3'
): AuctionLedgerV1Response {
  const count = (state: string) => rows.filter((row) => row.outcome.state === state).length;
  return {
    asOf: '2026-12-07T03:00:00Z',
    calculationVersion: 'auction-ledger-2',
    window: { fromMonth: '2026-01', throughMonth: '2026-12' },
    basis: { roundSummaryBuildId: '9', learnedValueBuild: null },
    businesses: [{ businessId, linked: true }],
    counts: {
      rows: rows.length,
      awarded: count('awarded'),
      failed: count('failed'),
      undetermined: count('undetermined')
    },
    rows: [...rows]
  };
}
