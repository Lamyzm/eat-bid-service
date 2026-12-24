/** 홈 순수 함수 시험이 쓰는 응답 조각이다. 이름은 지어낸 것이고, 계약 schema를 지나지 않는 필드는 두지 않는다(시험이 schema로 한 번 확인한다). */
import type { MyHomeRowWire, MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

export const value = (rate: string, amount = '5000000.00') => ({
  rate: { value: rate, unit: 'percentage-points' as const },
  amount: { amount, currency: 'KRW' as const }
});

type OpenedState = Extract<MyHomeRowWire['state'], { kind: 'opened' }>;
type WaitingState = Extract<MyHomeRowWire['state'], { kind: 'before-opening' }>;
type RowBase = Partial<Omit<MyHomeRowWire, 'state'>>;

const base = (input: RowBase) => ({
  auctionId: '100',
  businessId: '1',
  openedAt: '2026-11-23T01:00:00Z',
  organization: { organizationId: '900', label: '새봄초등학교' },
  title: null,
  itemLabel: '육류',
  ...input
});

export function openedRow(
  input: RowBase & { readonly state?: Partial<OpenedState> }
): MyHomeRowWire {
  const { state, ...row } = input;
  return {
    ...base(row),
    state: {
      kind: 'opened',
      result: 'above-floor',
      own: { value: value('90.1000'), belowFloor: false, won: false },
      rank: null,
      outcome: { state: 'awarded', winning: value('89.5000') },
      floor: value('89.3000'),
      winner: { supplierPartyId: '7001', name: '주식회사 가나푸드' },
      replay: {
        state: 'value',
        value: value('89.4000'),
        modelId: 'k2',
        won: true,
        inSample: false
      },
      publishedAt: null,
      ...state
    }
  };
}

export function waitingRow(
  input: RowBase & { readonly state?: Partial<WaitingState> }
): MyHomeRowWire {
  const { state, ...row } = input;
  return {
    ...base(row),
    state: {
      kind: 'before-opening',
      submitted: value('90.5310'),
      listedBidCount: { count: 55, observedAt: '2026-11-23T00:30:00Z' },
      ...state
    }
  };
}

export const figures = (input: Partial<MyHomeV2FiguresInput> = {}) => ({
  entered: 0,
  won: 0,
  aboveFloor: 0,
  belowFloor: 0,
  failed: 0,
  unknown: 0,
  rosterPending: 0,
  replay: { kind: 'none' as const },
  ...input
});
type MyHomeV2FiguresInput = Omit<
  Extract<MyHomeV2Response['thisMonth'], { kind: 'rows' }>['figures'],
  'replay'
>;

export const replayFigures = (input: {
  readonly compared?: number;
  readonly won?: number;
  readonly replayWon?: number;
  readonly replayWonMissed?: number;
  readonly amount?: string;
}) => {
  const { compared = 0, won = 0, replayWon = 0, replayWonMissed = 0, amount = '0.00' } = input;
  const money = { amount, currency: 'KRW' as const };
  return {
    compared,
    won,
    wonAmount: money,
    replayWon,
    replayAmount: money,
    missed: compared - won,
    replayWonMissed,
    replayAmountMissed: money
  };
};

/** 2026-11-23(월) 10:42의 홈이다. */
export function homeResponse(input: Partial<MyHomeV2Response> = {}): MyHomeV2Response {
  return {
    today: '2026-11-23',
    month: '2026-11',
    businesses: [{ businessId: '1', linked: true, extensionConnectedAt: '2026-11-01T00:00:00Z' }],
    situation: { kind: 'opening-day' },
    openingDay: { kind: 'none' },
    thisMonth: { kind: 'empty', month: '2026-11' },
    replayWins: { kind: 'no-replay', fromMonth: '2025-12', throughMonth: '2026-11' },
    basis: {
      asOf: '2026-11-23T01:42:00Z',
      calculationVersion: 'home-2',
      roundSummaryBuildId: '1',
      replayBuild: null
    },
    ...input
  };
}
