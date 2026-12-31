/**
 * @module 책임: 명단이 나오기 전이나 유찰된 공고에서 사업장마다 넣은 값과 eatbid 값을 한 줄로 맞춘다. 이용권이 없어 서버가 주지 않은 값은 잠금으로 남긴다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { gapOf, rateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

export interface MoneyRate {
  readonly rate: Rate;
  readonly amount: string;
}

export type EatbidCell =
  | {
      readonly kind: 'value';
      /** 유찰 공고의 응답은 방식을 싣지 않아 null이다. */
      readonly modelId: string | null;
      readonly value: MoneyRate;
    }
  | { readonly kind: 'locked' }
  /** 드릴 값인데 아직 없거나 읽지 못했다. 값을 내지 않는 공고(`none`)와 섞으면 빠진 사업장이 보이지 않는다. */
  | { readonly kind: 'not-computed' }
  /** 하한율 때문에 내지 않는 공고는 그 까닭을 화면이 말한다. 그 밖의 까닭은 모른다. */
  | { readonly kind: 'none'; readonly byFloorRate: boolean };

export interface OwnValue {
  readonly businessId: string;
  readonly name: string;
  readonly bid: MoneyRate | null;
  readonly eatbid: EatbidCell;
  /** 넣은 값 − eatbid 값이다. 둘 다 보일 때만 있다. */
  readonly gap: Rate | null;
}

type Before = Extract<MyAuctionOutcomeV1Response, { state: 'not-opened' }>['beforeOpening'];
type BeforeCell = NonNullable<Before>['rows'][number]['eatbid'];
type Opened = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>;

function beforeCell(cell: BeforeCell): EatbidCell {
  switch (cell.state) {
    case 'value':
      return {
        kind: 'value',
        modelId: cell.modelId,
        value: {
          rate: rateOf(cell.position.baseRelativeRate.value),
          amount: cell.position.amount.amount
        }
      };
    case 'no-pass':
      return { kind: 'locked' };
    case 'not-computed':
      return { kind: 'not-computed' };
    case 'floor-rate-excluded':
      return { kind: 'none', byFloorRate: true };
    case 'not-offered':
      return { kind: 'none', byFloorRate: false };
  }
}

interface LedgerValue {
  readonly rate: { readonly value: string };
  readonly amount: { readonly amount: string };
}

function moneyRate(value: LedgerValue | null): MoneyRate | null {
  return value === null ? null : { rate: rateOf(value.rate.value), amount: value.amount.amount };
}

function named(
  rows: readonly Omit<OwnValue, 'name' | 'gap'>[],
  businesses: readonly OwnBusiness[]
): readonly OwnValue[] {
  const names = new Map(businesses.map(({ businessId, name }) => [businessId, name]));
  return rows.flatMap((row) => {
    const name = names.get(row.businessId);
    if (name === undefined) return [];
    const { bid, eatbid } = row;
    const gap = bid === null || eatbid.kind !== 'value' ? null : gapOf(bid.rate, eatbid.value.rate);
    return [{ ...row, name, gap }];
  });
}

export function valuesBefore(
  before: Before,
  businesses: readonly OwnBusiness[]
): readonly OwnValue[] {
  return named(
    (before?.rows ?? []).map(({ businessId, bid, eatbid }) => ({
      businessId,
      bid: moneyRate(bid),
      eatbid: beforeCell(eatbid)
    })),
    businesses
  );
}

type ShownValue = Opened['rows'][number]['shownValue'];

/** 값이 하나도 없는 공고에서는 열을 두지 않으므로 까닭도 적지 않는다. */
function shownCell(shown: ShownValue, offered: boolean): EatbidCell {
  if (shown.state === 'value')
    return {
      kind: 'value',
      modelId: null,
      value: { rate: rateOf(shown.value.rate.value), amount: shown.value.amount.amount }
    };
  if (!offered) return { kind: 'none', byFloorRate: false };
  return { kind: shown.reason === 'outside-pass' ? 'locked' : 'not-computed' };
}

/** 유찰된 공고는 넣은 사업장만 보인다. eatbid 값은 그때 받은 값이다. */
export function valuesAfter(
  outcome: Opened,
  businesses: readonly OwnBusiness[]
): readonly OwnValue[] {
  const entered = outcome.rows.filter(({ bid }) => bid !== null);
  const offered = entered.some(({ shownValue }) => shownValue.state === 'value');
  return named(
    entered.map(({ businessId, bid, shownValue }) => ({
      businessId,
      bid: moneyRate(bid),
      eatbid: shownCell(shownValue, offered)
    })),
    businesses
  );
}
