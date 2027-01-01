/**
 * @module 책임: 개찰 전과 유찰의 맨 위 칸이 보일 값을 정한다 — 고른 사업장의 큰 값과 그 아래 줄, 사업장마다의 칸, 제목 옆에 설 말. 넣은 사업장은 실제로 넣은 값이 앞에
 * 서고, 추천은 다르게 넣었을 때만 곁에 남는다. 그 판정은 `entities/own-value`가 한다(PDR-0046 `넣은 값과 추천`).
 */
import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { offerFace, type OfferWords } from '@/entities/own-value/utils/offer-face';
import {
  ownFace,
  type OwnFace,
  type OwnValue as OwnState
} from '@/entities/own-value/utils/own-value';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { withoutPercent } from '@/shared/lib/number-format';

import type { BusinessCell } from '@/app/(workspace)/auctions/[auctionId]/_utils/business-cells';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import {
  valueText,
  type EatbidCell,
  type OwnValue
} from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';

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

const WORDS: OfferWords = { offer: RECOMMENDED_NAME, absent: NO_VALUE_WORD };

const ownOf = ({ bid, eatbid }: OwnValue): OwnState => ({
  entered: bid === null ? null : valueText(bid),
  offer: eatbid.kind === 'value' ? { kind: 'value', value: valueText(eatbid.value) } : eatbid
});

function cellMain({ main }: OwnFace, eatbid: EatbidCell): BusinessCell['main'] {
  switch (main.kind) {
    case 'value':
      return { kind: 'value', text: withoutPercent(main.percent) };
    case 'unknown':
      return { kind: 'none', reason: '넣음' };
    case 'absent':
      return eatbid.kind === 'locked'
        ? { kind: 'locked' }
        : { kind: 'none', reason: NO_VALUE_WORD[main.reason] };
  }
}

export function valueCells(
  rows: readonly OwnValue[],
  { biddable, isOver }: { readonly biddable: boolean; readonly isOver: boolean }
): readonly BusinessCell[] {
  const isMixed = enteredIn(rows) > 0;
  return rows.map((row): BusinessCell => {
    const { businessId, name, bid, eatbid } = row;
    const face = ownFace(ownOf(row), biddable);
    const offered = eatbid.kind === 'value' || eatbid.kind === 'locked';
    return {
      businessId,
      name,
      main: cellMain(face, eatbid),
      note:
        bid !== null
          ? { text: '넣음', tone: 'plain' }
          : offered && (isMixed || isOver)
            ? { text: isMixed ? '추천' : null, tone: 'offer' }
            : null,
      suggested: face.other === null ? null : withoutPercent(face.other.percent),
      amount: face.amount,
      copy: face.copy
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
        : offerFace(ownOf(standing), { isTinted: entered > 0, biddable, floorRate, words: WORDS })
  };
}
