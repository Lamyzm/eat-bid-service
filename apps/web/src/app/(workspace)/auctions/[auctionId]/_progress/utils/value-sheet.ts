/**
 * @module 책임: 펼친 파란 칸의 표가 사업장 한 줄에 보일 글 — 추천, 금액, 복사할 금액, 넣은 값, 둘의 차이 — 을 정하고, 그림에 찍을 이번 값을 고른다. 보일 추천이 하나도
 * 없는 공고에서는 금액과 차이의 열을 두지 않는다.
 */
import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { formatPercentPointDelta } from '@/shared/lib/number-format';

import {
  isSameValue,
  type EatbidCell,
  type OwnValue
} from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import { ratePercent } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { wonDigits, wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import type { PlaceMark } from './place-plot';

export type OfferCell =
  | {
      readonly kind: 'value';
      readonly percent: string;
      readonly amount: string;
      /** 마감이 지난 금액은 넣을 데가 없어 복사를 두지 않는다. */
      readonly digits: string | null;
    }
  | { readonly kind: 'locked' }
  | { readonly kind: 'word'; readonly text: string };

export interface SheetRow {
  readonly businessId: string;
  readonly name: string;
  readonly offer: OfferCell;
  readonly bid: string | null;
  readonly gap: string | null;
}

export interface ValueSheet {
  readonly rows: readonly SheetRow[];
  readonly hasOffer: boolean;
  readonly hasCopy: boolean;
  readonly isLocked: boolean;
}

function offerCell(cell: EatbidCell, biddable: boolean): OfferCell {
  switch (cell.kind) {
    case 'value':
      return {
        kind: 'value',
        percent: ratePercent(cell.value.rate),
        amount: wonText(cell.value.amount),
        digits: biddable ? wonDigits(cell.value.amount) : null
      };
    case 'locked':
      return { kind: 'locked' };
    case 'not-computed':
      return { kind: 'word', text: NO_VALUE_WORD['not-computed'] };
    case 'none':
      return { kind: 'word', text: '–' };
  }
}

function gapText({ bid, eatbid, gap }: OwnValue): string | null {
  if (bid === null || eatbid.kind !== 'value' || gap === null) return null;
  return isSameValue(bid, eatbid.value) ? '같은 값' : formatPercentPointDelta(gap.text);
}

export function valueSheet(values: readonly OwnValue[], biddable: boolean): ValueSheet {
  const hasOffer = values.some(({ eatbid }) => eatbid.kind === 'value');
  return {
    rows: values.map((value) => ({
      businessId: value.businessId,
      name: value.name,
      offer: offerCell(value.eatbid, biddable),
      bid: value.bid === null ? null : ratePercent(value.bid.rate),
      gap: gapText(value)
    })),
    hasOffer,
    hasCopy: hasOffer && biddable,
    isLocked: values.some(({ eatbid }) => eatbid.kind === 'locked')
  };
}

/** 넣은 사업장은 넣은 값, 아니면 추천을 찍는다. */
export function placeMarks(values: readonly OwnValue[]): readonly PlaceMark[] {
  return values.flatMap(({ businessId, bid, eatbid }): readonly PlaceMark[] => {
    if (bid !== null) return [{ key: businessId, rate: bid.rate, isOffer: false }];
    return eatbid.kind === 'value'
      ? [{ key: businessId, rate: eatbid.value.rate, isOffer: true }]
      : [];
  });
}
