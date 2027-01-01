/** 넣을 공고 시험에서 계정마다 다른 응답(값, 최근 1년 넣은 지역·품목, 이용권)과 학교 기록이다. 값은 지어낸 것이고 같은 공고와 사업장이면 늘 같다. */
import { Temporal } from '@eatbid/domain';
import {
  myBidHistorySummaryV1ResponseSchema,
  myEnteredAuctionsV1ResponseSchema,
  myNoticeValuesV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';
import {
  organizationBiddersV1ResponseSchema,
  organizationRoundsV1ResponseSchema
} from '@eatbid/contracts/api/v1/organizations';
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';

import { noticePercent } from '../notice-value';
import { HOUR, instantSecondsIso, kstDateOf, lineage } from '../open-auction-rows';
import { RECENT_ITEMS, RECENT_LABELS, workArea } from './areas';
import type { WorkNotice } from './notices';

export interface WorkBusiness {
  readonly businessId: string;
  readonly linked: boolean;
}

/** 등록한 차례가 값을 정한다. */
export type IndexedBusiness = WorkBusiness & { readonly index: number };

const DAY = 24 * HOUR;
/** 이 차례부터의 사업장과 기록이 이어지지 않은 사업장은 넣은 기록이 적어 전국 규칙으로 값을 받는다. */
const FEW_BIDS_FROM = 8;
const rate = (value: number) => ({ value: value.toFixed(4), unit: 'percentage-points' as const });
const won = (value: number) => ({ amount: `${Math.round(value)}.00`, currency: 'KRW' as const });
const now = () => instantSecondsIso(Date.now());

function cellOf(
  notice: WorkNotice,
  business: Omit<IndexedBusiness, 'businessId'> | null,
  nopass: boolean
) {
  const { floorRate, baseAmount, auctionAttemptId } = notice.wire;
  if (floorRate?.value === '88.000') return { state: 'floor-rate-excluded' as const };
  if (floorRate === null || baseAmount === null) return { state: 'not-offered' as const };
  if (nopass) return { state: 'no-pass' as const };
  if (Number(auctionAttemptId) % 23 === 0) return { state: 'not-computed' as const };
  const percent = noticePercent(auctionAttemptId, business?.index ?? null);
  const position = {
    baseRelativeRate: rate(percent),
    amount: won((Number(baseAmount.amount) * percent) / 100)
  };
  if (business === null) return { state: 'value' as const, position };
  return !business.linked || business.index >= FEW_BIDS_FROM
    ? {
        state: 'value' as const,
        method: 'national-rule' as const,
        position,
        nationalReason: { reason: 'few-bids' as const, bidCount: 4 }
      }
    : { state: 'value' as const, method: 'market-pick' as const, position, nationalReason: null };
}

/** 공고 하나에 값이 있는지다. 사업장마다의 하한율과 기초금액은 같아 공고에 하나다. */
export function valueStateOf(notice: WorkNotice, nopass: boolean, unopened: boolean) {
  const { state } = cellOf(notice, null, nopass);
  return unopened && state === 'value' ? ('not-opened' as const) : state;
}

type Cell = ReturnType<typeof cellOf> | { readonly state: 'not-opened' };

function summaryOf(national: Cell, cells: readonly Cell[]) {
  if (cells.some(({ state }) => state === 'not-opened'))
    return { kind: 'none', reason: 'not-opened' };
  const values = cells
    .flatMap((cell) => (cell.state === 'value' ? [cell] : []))
    .toSorted((left, right) =>
      left.position.baseRelativeRate.value.localeCompare(right.position.baseRelativeRate.value)
    );
  const low = values[0]?.position;
  const high = values.at(-1)?.position;
  if (low === undefined || high === undefined)
    return national.state === 'value'
      ? { kind: 'national', position: national.position }
      : { kind: 'none', reason: national.state };
  if (values.every((cell) => 'method' in cell && cell.method === 'national-rule'))
    return { kind: 'national', position: low };
  return low.baseRelativeRate.value === high.baseRelativeRate.value
    ? { kind: 'business', position: low }
    : { kind: 'business-range', low, high };
}

export function noticeValuesResponse(
  notices: readonly WorkNotice[],
  businesses: readonly IndexedBusiness[],
  nopass: boolean,
  unopened: (auctionId: string) => boolean = () => false
) {
  return myNoticeValuesV1ResponseSchema.parse({
    rows: notices.map((notice) => {
      const national = cellOf(notice, null, nopass);
      const closed = unopened(notice.wire.auctionAttemptId);
      const cells = businesses.map(({ businessId, ...business }) => {
        const cell = cellOf(notice, business, nopass);
        return {
          businessId,
          cell: closed && cell.state === 'value' ? { state: 'not-opened' as const } : cell
        };
      });
      return {
        auctionId: notice.wire.auctionAttemptId,
        national,
        businesses: cells,
        summary: summaryOf(
          national,
          cells.map(({ cell }) => cell)
        )
      };
    }),
    businesses: businesses.map(({ businessId, linked }) => ({ businessId, linked })),
    meta: {
      asOf: now(),
      calculationVersion: 'notice-values-v1',
      openAuctionSnapshotBuild: lineage('open-auctions-v2', null)
    }
  });
}

/** 번호가 7로 나누어떨어지는 공고를 넣었다. 사업장마다 넣은 공고가 달라 한 공고를 넣은 사업장 수도 여러 가지다. */
const enteredBusinesses = (auctionId: string, businesses: readonly IndexedBusiness[]) =>
  Number(auctionId) % 7 === 0
    ? businesses.filter(
        ({ businessId, linked }) => linked && (Number(auctionId) / 7 + Number(businessId)) % 3 !== 0
      )
    : [];

/** 추천대로 넣은 곳, 다르게 넣은 곳, 기초금액을 몰라 비율이 없는 곳이 한 공고에 섞인다. 값이 없는 공고에도 넣은 금액은 있다. */
function enteredAmount({ wire }: WorkNotice, { businessId, index }: IndexedBusiness) {
  const { auctionAttemptId, baseAmount } = wire;
  const offered = noticePercent(auctionAttemptId, index);
  const percent = (Number(auctionAttemptId) / 7 + Number(businessId)) % 6 === 2 ? 91.27 : offered;
  return {
    businessId,
    amount: won((Number(baseAmount?.amount ?? 8_400_000) * percent) / 100),
    rate: baseAmount === null ? null : rate(percent)
  };
}

export function enteredResponse(
  notices: readonly WorkNotice[],
  businesses: readonly IndexedBusiness[],
  withAmounts: boolean
) {
  return myEnteredAuctionsV1ResponseSchema.parse({
    auctions: notices.flatMap((notice) => {
      const { auctionAttemptId } = notice.wire;
      const entered = enteredBusinesses(auctionAttemptId, businesses);
      return entered.length === 0
        ? []
        : [
            {
              auctionId: auctionAttemptId,
              businessIds: entered.map(({ businessId }) => businessId),
              observedAt: now(),
              ...(withAmounts
                ? { amounts: entered.map((business) => enteredAmount(notice, business)) }
                : {})
            }
          ];
    }),
    truncated: false,
    meta: { asOf: now() }
  });
}

const tallyOf = (recorded: boolean) => ({
  state: recorded ? 'counted' : 'not-linked',
  noticeCount: recorded ? 312 : 0,
  areas: recorded
    ? RECENT_LABELS.map((label, index) => ({ area: workArea(label), count: 184 - index * 13 }))
    : [],
  unknownAreaCount: 0,
  items: recorded
    ? RECENT_ITEMS.map((item, index) => ({
        itemCodeValueId: String(8_801 + index),
        item,
        count: 240 - index * 60
      }))
    : [],
  emptyItemCount: recorded ? 9 : 0,
  unknownItemCount: 0
});

/** 넣은 기록이 이어진 사업장이 하나라도 있어야 지역과 품목이 있다. */
export function bidHistoryResponse(businesses: readonly WorkBusiness[]) {
  return myBidHistorySummaryV1ResponseSchema.parse({
    window: { openedFrom: instantSecondsIso(Date.now() - 365 * DAY), openedBefore: now() },
    total: tallyOf(businesses.some(({ linked }) => linked)),
    businesses: businesses.map(({ businessId, linked }) => ({ businessId, ...tallyOf(linked) })),
    meta: {
      asOf: now(),
      calculationVersion: 'bid-history-summary-v1',
      firmRoundBuild: lineage('firm-rounds-v1', null),
      eligibilityRoundBuild: lineage('eligibility-rounds-v1', null),
      roundSummaryBuild: lineage('round-summary-v1', null)
    }
  });
}

const BIDDERS = [
  '가나푸드',
  '다라유통',
  '마바축산',
  '사아식품',
  '자차농산',
  '카타수산',
  '파하미트',
  '너른들축산',
  '별빛식품',
  '물결수산',
  '아침뜰유통',
  '도담미트'
] as const;

/** 학교 번호의 끝자리가 5이면 지난 기록이 없는 학교다. 처음 연 카드의 학교에는 기록이 있어야 해서, 그 학교의 끝자리(0)를 피했다. */
const isNew = (organizationId: string) => organizationId.endsWith('5');

export function organizationRoundsResponse(organizationId: string, floorRate: string | undefined) {
  const count = isNew(organizationId) ? 0 : 6 + (Number(organizationId) % 9);
  return organizationRoundsV1ResponseSchema.parse({
    rounds: Array.from({ length: count }, (_, index) => {
      const base = 8_400_000 + index * 310_000;
      const floor = 88.9 + ((Number(organizationId) + index * 7) % 21) / 10;
      const winning = floor + 0.02 + ((Number(organizationId) + index * 13) % 9) / 50;
      const party = (Number(organizationId) + index) % BIDDERS.length;
      const failed = index % 7 === 5;
      return {
        auctionId: String(6_000_001 + Number(organizationId) * 40 + index),
        openedAt: instantSecondsIso(Date.now() - (28 + index * 31) * DAY),
        displayBidNo: null,
        items: ['육류'],
        floorRate: floorRate === undefined ? null : { value: floorRate, unit: 'percentage-points' },
        baseAmount: won(base),
        floor: { rate: rate(floor), amount: won((base * floor) / 100) },
        outcome: failed
          ? { state: 'failed' }
          : {
              state: 'awarded',
              winning: { rate: rate(winning), amount: won((base * winning) / 100) }
            },
        winner: failed ? null : { supplierPartyId: String(9_500 + party), name: BIDDERS[party] },
        bidderCount: 14 + (index % 11)
      };
    }),
    facets: {
      items: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: item === '육류' ? count : 0 })),
      itemUnobserved: 0
    },
    meta: {
      asOf: now(),
      window: { openedFrom: instantSecondsIso(Date.now() - 730 * DAY), openedBefore: now() },
      lineage: lineage('org-rounds-v1', null),
      sampleCount: count
    }
  });
}

const month = (date: Temporal.PlainDate) => date.toString().slice(0, 7);

export function organizationBiddersResponse(organizationId: string) {
  const today = Temporal.PlainDate.from(kstDateOf(now()));
  const auctionCount = isNew(organizationId) ? 0 : 22;
  const bidders =
    auctionCount === 0
      ? []
      : BIDDERS.map((name, index) => ({
          supplierPartyId: String(9_500 + index),
          name,
          bidCount: 21 - index,
          wonCount: Math.max(0, 4 - index)
        }));
  return organizationBiddersV1ResponseSchema.parse({
    bidders,
    meta: {
      asOf: now(),
      window: { fromMonth: month(today.subtract({ months: 11 })), throughMonth: month(today) },
      lineage: lineage('firm-rounds-v1', null),
      auctionCount,
      bidderCount: bidders.length
    }
  });
}
