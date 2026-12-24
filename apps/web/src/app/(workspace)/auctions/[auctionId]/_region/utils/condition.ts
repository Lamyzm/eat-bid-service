/**
 * @module 책임: 지역 낙찰률에서 고르는 분석 조건(지역, 품목, 기간, 하한율, 참여 업체 수, 기초금액)의 꼴과 처음 값, 바뀐 개수, 화면 글, 조회 조건으로 옮기는 셈을
 * 갖는다. 처음 값은 접힌 칸이 물은 조건과 같다.
 */
import { CODE_SCHEME_NAMES } from '@eatbid/contracts/atoms/code-scheme-names';

import type { AnalysisDistributionQueryInput } from '@/api/analysis';
import { kstDateDays, kstDateTextOfDays } from '@/shared/lib/instant-clock';

import {
  itemPicksText,
  itemsQuery,
  type ItemPick
} from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import type { Notice, NoticeRegion } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';

export type Area =
  | { readonly kind: 'national' }
  | { readonly kind: 'sido'; readonly sido: NoticeRegion }
  | { readonly kind: 'sigungu'; readonly sido: NoticeRegion; readonly sigungu: NoticeRegion };

export const RECENTS = [
  { value: '1', text: '1개월', days: 30 },
  { value: '3', text: '3개월', days: 91 },
  { value: '6', text: '6개월', days: 183 },
  { value: '12', text: '1년', days: 365 },
  { value: '24', text: '2년', days: 730 }
] as const;
export type Recent = (typeof RECENTS)[number]['value'];
/** 달력에서 고를 수 있는 가장 앞날까지의 날 수다. 이 학교 회차 조회의 기간(24개월)과 같다. */
export const CALENDAR_DAYS = 730;

export interface DayRange {
  readonly from: string;
  readonly to: string;
}

export const BIDDER_RANGES = [
  { value: 'all', text: '전체', query: {} },
  { value: 'few', text: '30곳 미만', query: { listCountMax: 29 } },
  { value: 'middle', text: '30~59곳', query: { listCountMin: 30, listCountMax: 59 } },
  { value: 'many', text: '60곳 이상', query: { listCountMin: 60 } }
] as const;
export type BidderRange = (typeof BIDDER_RANGES)[number]['value'];

export const AMOUNT_RANGES = [
  { value: 'all', text: '전체' },
  { value: 'near', text: '이 공고의 0.5~2배' }
] as const;
export type AmountRange = (typeof AMOUNT_RANGES)[number]['value'];

export interface RegionCondition {
  readonly area: Area;
  /** 비어 있으면 전체 품목이다. */
  readonly items: readonly ItemPick[];
  readonly period: Recent | DayRange;
  /** 공고 응답의 하한율 글자 그대로다. */
  readonly floorRate: string;
  readonly bidders: BidderRange;
  readonly amount: AmountRange;
}

export type ConditionKey = keyof RegionCondition;

/** 지역과 하한율을 모르는 공고는 견줄 조건을 만들 수 없다. */
export function firstCondition(notice: Notice): RegionCondition | null {
  if (notice.sido === null || notice.floorRate === null) return null;
  return {
    area: { kind: 'sido', sido: notice.sido },
    items: notice.items,
    period: '12',
    floorRate: notice.floorRate,
    bidders: 'all',
    amount: 'all'
  };
}

export function floorRateText(floorRate: string): string {
  return `${Number(floorRate)}%`;
}

/** 학교 급식 공고의 두 하한율이다. 이 공고가 다른 하한율이면 그것도 고를 수 있다. */
export function floorRatesOf(
  own: string
): readonly { readonly value: string; readonly text: string }[] {
  const known = ['90.000', '88.000'];
  const rates = known.some((rate) => Number(rate) === Number(own))
    ? known.map((rate) => (Number(rate) === Number(own) ? own : rate))
    : [own, ...known];
  return rates.map((value) => ({ value, text: floorRateText(value) }));
}

export function areaName(area: Area): string {
  switch (area.kind) {
    case 'national':
      return '전국';
    case 'sido':
      return area.sido.name;
    case 'sigungu':
      return area.sigungu.name;
  }
}

export function areaKey(area: Area): string {
  switch (area.kind) {
    case 'national':
      return 'national';
    case 'sido':
      return `sido-${area.sido.codeValueId}`;
    case 'sigungu':
      return `sigungu-${area.sigungu.codeValueId}`;
  }
}

export function rangeOf(period: RegionCondition['period'], today: string): DayRange {
  if (typeof period !== 'string') return period;
  const days = RECENTS.find(({ value }) => value === period)?.days ?? 365;
  return { from: kstDateTextOfDays(kstDateDays(today) - days), to: today };
}

/** `26.11.20` */
export function dotDate(date: string): string {
  const [year = '', month, day] = date.split('-');
  return `${year.slice(2)}.${Number(month)}.${Number(day)}`;
}

export const CONDITION_NAMES: Readonly<Record<ConditionKey, string>> = {
  area: '지역',
  items: '품목',
  period: '기간',
  floorRate: '하한율',
  bidders: '참여 업체 수',
  amount: '기초금액'
};

export function conditionText(condition: RegionCondition, key: ConditionKey): string {
  switch (key) {
    case 'area':
      return areaName(condition.area);
    case 'items':
      return itemPicksText(condition.items);
    case 'period': {
      const { period } = condition;
      return typeof period === 'string'
        ? (RECENTS.find(({ value }) => value === period)?.text ?? '')
        : `${dotDate(period.from)}~${dotDate(period.to)}`;
    }
    case 'floorRate':
      return floorRateText(condition.floorRate);
    case 'bidders':
      return BIDDER_RANGES.find(({ value }) => value === condition.bidders)?.text ?? '';
    case 'amount':
      return AMOUNT_RANGES.find(({ value }) => value === condition.amount)?.text ?? '';
  }
}

export function isChanged(
  condition: RegionCondition,
  first: RegionCondition,
  key: ConditionKey
): boolean {
  switch (key) {
    case 'area':
      return areaKey(condition.area) !== areaKey(first.area);
    case 'items':
      return condition.items.toSorted().join(',') !== first.items.toSorted().join(',');
    default:
      return condition[key] !== first[key];
  }
}

export const CONDITION_KEYS: readonly ConditionKey[] = [
  'area',
  'items',
  'period',
  'floorRate',
  'bidders',
  'amount'
];

export function changedCount(condition: RegionCondition, first: RegionCondition): number {
  return CONDITION_KEYS.filter((key) => isChanged(condition, first, key)).length;
}

function areaQuery(area: Area) {
  switch (area.kind) {
    case 'national':
      return { comparisonScope: 'national' } as const;
    case 'sido':
      return {
        comparisonScope: 'region',
        comparisonRegionScheme: CODE_SCHEME_NAMES.auctionLocationSido,
        comparisonRegionCodeValueId: area.sido.codeValueId
      } as const;
    case 'sigungu':
      return {
        comparisonScope: 'region',
        comparisonRegionScheme: CODE_SCHEME_NAMES.auctionLocationSigungu,
        comparisonRegionCodeValueId: area.sigungu.codeValueId
      } as const;
  }
}

/** 분석 조회들이 함께 받는 조건이다. 요약(`include`, `below`)은 분포만 받으므로 분포가 따로 얹는다. */
export type MarketQuery = Omit<AnalysisDistributionQueryInput, 'include' | 'below'>;

/** 학교, 낙찰 방식, 오늘 날짜는 접힌 칸이 물은 조건에서 그대로 가져온다. */
export function marketQuery(
  first: AnalysisDistributionQueryInput,
  condition: RegionCondition,
  baseAmount: string
): MarketQuery {
  const { organizationId, dateBasis, awardMethodCodeValueId, rateBasis, to } = first;
  return {
    organizationId,
    ...rangeOf(condition.period, to),
    dateBasis,
    ...areaQuery(condition.area),
    floorRate: condition.floorRate,
    awardMethodCodeValueId,
    ...itemsQuery(condition.items),
    ...BIDDER_RANGES.find(({ value }) => value === condition.bidders)?.query,
    ...(condition.amount === 'near' ? { baseAmountNear: baseAmount } : {}),
    rateBasis
  };
}
