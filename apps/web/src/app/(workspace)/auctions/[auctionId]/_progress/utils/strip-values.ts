/**
 * @module 책임: 개찰 전과 유찰의 맨 위 칸이 보일 값을 정한다 — 고른 사업장의 큰 값과 그 아래 줄, 사업장마다의 칸, 제목 옆에 설 말. 넣은 사업장은 실제로 넣은 값이 앞에
 * 서고, 추천은 다르게 넣었을 때만 곁에 남으며, 복사하는 금액은 늘 추천이다(PDR-0046 `넣은 값과 추천`).
 */
import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';

import type { BusinessCell } from '@/app/(workspace)/auctions/[auctionId]/_utils/business-cells';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { rateDigits, ratePercent } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { wonDigits, wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import type { EatbidCell, MoneyRate, OwnValue } from './own-values';

/** 사업장을 등록한 차례로 세운다. 응답에 없는 사업장은 값이 없는 줄로 남겨, 칸이 빠진 것을 사업장이 없는 것으로 읽지 않게 한다. */
export function inRegisteredOrder(
  values: readonly OwnValue[],
  businesses: readonly OwnBusiness[]
): readonly OwnValue[] {
  const rows = new Map(values.map((value) => [value.businessId, value]));
  return businesses.map(
    ({ businessId, name }) =>
      rows.get(businessId) ?? {
        businessId,
        name,
        bid: null,
        eatbid: { kind: 'none', byFloorRate: false },
        gap: null
      }
  );
}

const enteredIn = (rows: readonly OwnValue[]) => rows.filter(({ bid }) => bid !== null).length;

/** 추천은 원 단위로 맞춘 금액이라 추천대로 넣어도 %의 끝자리가 다를 수 있다. 보이는 글이 같거나 금액이 같으면 같은 값이다. */
export function isSameValue(bid: MoneyRate, offer: MoneyRate): boolean {
  return (
    ratePercent(bid.rate) === ratePercent(offer.rate) ||
    wonDigits(bid.amount) === wonDigits(offer.amount)
  );
}

/** 넣은 값과 다른 추천이다. */
export function otherOffer({ bid, eatbid }: OwnValue): MoneyRate | null {
  return bid === null || eatbid.kind !== 'value' || isSameValue(bid, eatbid.value)
    ? null
    : eatbid.value;
}

export function floorRateReason(floorRate: string | null): string {
  return `하한율 ${Number(floorRate ?? '88')}% 공고는 값이 없어요`;
}

export interface OfferFace {
  readonly head: string;
  readonly main:
    | { readonly kind: 'value'; readonly text: string; readonly isOffer: boolean }
    | { readonly kind: 'word'; readonly text: string };
  /** 금액이 없으면 그 자리에 까닭이 선다. */
  readonly amount: string | null;
  readonly reason: string | null;
  readonly copy: { readonly digits: string; readonly text: string } | null;
  /** 큰 값 아래의 한 줄이다. */
  readonly below:
    | { readonly kind: 'offer'; readonly percent: string; readonly amount: string }
    | { readonly kind: 'note'; readonly text: string }
    | null;
}

function wordOf(cell: Exclude<EatbidCell, { kind: 'value' }>): string {
  switch (cell.kind) {
    case 'locked':
      return NO_VALUE_WORD['outside-pass'];
    case 'not-computed':
      return NO_VALUE_WORD['not-computed'];
    case 'none':
      return NO_VALUE_WORD['not-offered'];
  }
}

type Shown =
  | { readonly kind: 'value'; readonly value: MoneyRate }
  | { readonly kind: 'word'; readonly text: string };

/** 넣은 사업장은 넣은 값, 아니면 추천이 앞에 선다. 둘 다 없으면 까닭 한마디다. */
function shownOf({ bid, eatbid }: OwnValue): Shown {
  if (bid !== null) return { kind: 'value', value: bid };
  return eatbid.kind === 'value'
    ? { kind: 'value', value: eatbid.value }
    : { kind: 'word', text: wordOf(eatbid) };
}

function belowOf(value: OwnValue, floorRate: string | null): OfferFace['below'] {
  const { eatbid } = value;
  if (value.bid === null) return null;
  const other = otherOffer(value);
  if (other !== null)
    return {
      kind: 'offer',
      percent: ratePercent(other.rate),
      amount: wonText(other.amount)
    };
  switch (eatbid.kind) {
    case 'value':
      return { kind: 'note', text: '추천과 같은 값' };
    case 'none':
      return eatbid.byFloorRate ? { kind: 'note', text: floorRateReason(floorRate) } : null;
    case 'locked':
      return { kind: 'note', text: '이용권이 있으면 추천을 볼 수 있어요' };
    case 'not-computed':
      return { kind: 'note', text: '추천은 아직 계산 전이에요' };
  }
}

export function offerFace(input: {
  readonly value: OwnValue;
  /** 넣은 사업장이 하나라도 있다. 값마다 무엇인지 색으로도 나눈다. */
  readonly isMixed: boolean;
  /** 아직 넣을 수 있다. 마감이 지난 금액은 넣을 데가 없어 복사를 두지 않는다. */
  readonly biddable: boolean;
  readonly floorRate: string | null;
}): OfferFace {
  const { value, isMixed, biddable, floorRate } = input;
  const { bid, eatbid } = value;
  const shown = shownOf(value);
  return {
    head: bid === null ? RECOMMENDED_NAME : '넣은 값',
    main:
      shown.kind === 'word'
        ? shown
        : {
            kind: 'value',
            text: ratePercent(shown.value.rate),
            isOffer: bid === null && isMixed
          },
    amount: shown.kind === 'word' ? null : wonText(shown.value.amount),
    reason:
      bid === null && eatbid.kind === 'none' && eatbid.byFloorRate
        ? floorRateReason(floorRate)
        : null,
    copy: biddable ? copyOf(eatbid) : null,
    below: belowOf(value, floorRate)
  };
}

function copyOf(eatbid: EatbidCell): BusinessCell['copy'] {
  return eatbid.kind === 'value'
    ? { digits: wonDigits(eatbid.value.amount), text: wonText(eatbid.value.amount) }
    : null;
}

function mainOf(shown: Shown, eatbid: EatbidCell): BusinessCell['main'] {
  if (shown.kind === 'value') return { kind: 'value', text: rateDigits(shown.value.rate) };
  return eatbid.kind === 'locked' ? { kind: 'locked' } : { kind: 'none', reason: shown.text };
}

export function valueCells(
  rows: readonly OwnValue[],
  { biddable, isOver }: { readonly biddable: boolean; readonly isOver: boolean }
): readonly BusinessCell[] {
  const isMixed = enteredIn(rows) > 0;
  return rows.map((row): BusinessCell => {
    const { businessId, name, bid, eatbid } = row;
    const other = otherOffer(row);
    const shown = shownOf(row);
    const offered = eatbid.kind === 'value' || eatbid.kind === 'locked';
    return {
      businessId,
      name,
      main: mainOf(shown, eatbid),
      note:
        bid !== null
          ? { text: '넣음', tone: 'plain' }
          : offered && (isMixed || isOver)
            ? { text: isMixed ? '추천' : null, tone: 'offer' }
            : null,
      suggested: other === null ? null : rateDigits(other.rate),
      amount: shown.kind === 'word' ? null : wonText(shown.value.amount),
      copy: biddable ? copyOf(eatbid) : null
    };
  });
}

export interface HeadWord {
  readonly text: string;
  readonly isOffer: boolean;
}

/** 사업장 칸의 숫자가 무엇인지 제목 옆에서 한 번 말한다. 보일 숫자가 없으면 말하지 않는다. */
export function headWords(rows: readonly OwnValue[], isOver: boolean): readonly HeadWord[] {
  const entered = enteredIn(rows) > 0;
  const offered = rows.some(({ eatbid: { kind } }) => kind === 'value' || kind === 'locked');
  if (!entered) return offered ? [{ text: RECOMMENDED_NAME, isOffer: isOver }] : [];
  return [
    { text: '넣은 값', isOffer: false },
    ...(offered ? [{ text: '추천', isOffer: true }] : [])
  ];
}

export function stripValues(input: {
  readonly values: readonly OwnValue[];
  readonly businesses: readonly OwnBusiness[];
  readonly standingId: string | null;
  readonly biddable: boolean;
  /** 결과가 나온 공고다. 개찰된 공고의 칸처럼 추천에 늘 제 색을 입힌다. */
  readonly isOver: boolean;
  readonly floorRate: string | null;
}) {
  const { values, businesses, standingId, biddable, isOver, floorRate } = input;
  const rows = inRegisteredOrder(values, businesses);
  const entered = enteredIn(rows);
  const standing = rows.find(({ businessId }) => businessId === standingId);
  return {
    rows,
    entered,
    hasValues: values.length > 0,
    cells: valueCells(rows, { biddable, isOver }),
    words: headWords(rows, isOver),
    offer:
      standing === undefined
        ? null
        : offerFace({ value: standing, isMixed: entered > 0, biddable, floorRate })
  };
}
