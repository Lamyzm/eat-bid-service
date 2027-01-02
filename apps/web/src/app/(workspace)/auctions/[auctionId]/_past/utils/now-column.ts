/**
 * @module 책임: 명단이 나오기 전의 이 공고를 지난 낙찰 그림의 `이번` 열로 바꾼다 — 고른 사업장이 넣은 값과 추천, 다른 사업장의 값, 열 아래에 적을 말. 낙찰값과 하한은 아직 없다.
 */
import { isSameValue } from '@/entities/own-value/utils/own-value';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';

import { valueText, type OwnValue } from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import { hasItem, type ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { LOOKS, type PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { ratePercent, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

export interface NowMark {
  /** 지난 공고의 줄과 같은 이름이다. 줄을 끄면 이번 열의 값도 함께 꺼진다. */
  readonly key: 'mine' | 'eatbid';
  readonly name: string;
  readonly look: PlotLook;
  readonly rate: Rate;
}

export interface NowDot {
  readonly businessId: string;
  /** eaT 명단에서 찾은 업체 번호다. 표가 그 사업장의 줄을 찾는다. */
  readonly party: string | null;
  /** 넣은 값이 있으면 넣은 값, 없으면 추천이다. */
  readonly kind: 'own' | 'eatbid';
  readonly rate: Rate;
}

export interface NowColumn {
  readonly auctionId: string;
  readonly monthDay: string;
  /** 고른 사업장의 이름이다. */
  readonly name: string | null;
  /** 고른 사업장이 넣은 값과 추천이다. 표는 둘이 같아도 줄마다 적는다. */
  readonly mine: Rate | null;
  readonly eatbid: Rate | null;
  /** 추천대로 넣었다. 둘이 한 점이므로 둘 다 켜져 있으면 넣은 값만 선다. */
  readonly followed: boolean;
  readonly others: readonly NowDot[];
  /** 열 아래에 적는 말이다. 명단을 기다리는 동안은 머리의 단계가 말하므로 없다. */
  readonly note: string | null;
}

/** 끈 줄을 뺀 이번 열이다. */
export interface DrawnNow {
  readonly marks: readonly NowMark[];
  readonly others: readonly NowDot[];
}

export interface NowSwitch {
  /** 고른 사업장이 넣은 값과 추천의 줄이다. 다른 사업장의 추천도 추천 줄을 따른다. */
  readonly isOn: (key: NowMark['key']) => boolean;
  /** 다른 사업장이 넣은 값의 줄이다. */
  readonly isOwnOn: (party: string | null) => boolean;
}

export function nowColumn(input: {
  readonly auctionId: string;
  readonly values: readonly OwnValue[];
  readonly businesses: readonly OwnBusiness[];
  readonly standingId: string | null;
  readonly monthDay: string;
  /** 개찰 시각이 지났다. */
  readonly opened: boolean;
}): NowColumn {
  const { auctionId, values, businesses, standingId, monthDay, opened } = input;
  const parties = new Map(
    businesses.map(({ businessId, supplierPartyId }) => [businessId, supplierPartyId])
  );
  const standing = values.find(({ businessId }) => businessId === standingId);
  const others = values.flatMap((value): NowDot[] => {
    const { businessId, bid, eatbid } = value;
    if (businessId === standingId) return [];
    const party = parties.get(businessId) ?? null;
    if (bid !== null) return [{ businessId, party, kind: 'own', rate: bid.rate }];
    return eatbid.kind === 'value'
      ? [{ businessId, party, kind: 'eatbid', rate: eatbid.value.rate }]
      : [];
  });
  const mine = standing?.bid ?? null;
  const offer = standing?.eatbid.kind === 'value' ? standing.eatbid.value : null;
  const firms = others.length + (mine === null && offer === null ? 0 : 1);
  return {
    auctionId,
    monthDay,
    name: standing?.name ?? null,
    mine: mine?.rate ?? null,
    eatbid: offer?.rate ?? null,
    followed: mine !== null && offer !== null && isSameValue(valueText(mine), valueText(offer)),
    others,
    note: firms > 1 ? `${firms}곳 값` : opened ? null : '개찰 전'
  };
}

/** 끈 줄을 먼저 빼고 같은 값을 합친다. 합친 뒤에 빼면 넣은 값을 끌 때 켜 둔 추천까지 사라진다. */
export function drawNow(
  { mine, eatbid, followed, others }: NowColumn,
  { isOn, isOwnOn }: NowSwitch
): DrawnNow {
  const bid = isOn('mine') ? mine : null;
  const offer = isOn('eatbid') && !(followed && bid !== null) ? eatbid : null;
  return {
    marks: [
      ...(bid === null
        ? []
        : [{ key: 'mine' as const, name: '넣은 값', look: LOOKS.mine, rate: bid }]),
      ...(offer === null
        ? []
        : [{ key: 'eatbid' as const, name: RECOMMENDED_NAME, look: LOOKS.eatbid, rate: offer }])
    ],
    others: others.filter(({ kind, party }) => (kind === 'own' ? isOwnOn(party) : isOn('eatbid')))
  };
}

/** 세로축이 담아야 하는 값이다. 추천만 담는다. 넣은 값은 자릿수를 빠뜨려 크게 벗어날 수 있어, 벗어나면 세모로 가리킨다. */
export function nowSpan({ eatbid, others }: NowColumn): readonly Rate[] {
  return [
    ...(eatbid === null ? [] : [eatbid]),
    ...others.filter(({ kind }) => kind === 'eatbid').map(({ rate }) => rate)
  ];
}

/** 그 품목의 지난 공고를 보고 있을 때만 이번 값을 나란히 세운다. 다른 품목의 낙찰값과는 견줄 수 없다. 비어 있으면 전체 품목이다. */
export function sharesItem(picked: readonly ItemPick[], items: readonly string[]): boolean {
  return hasItem({ items }, picked);
}

/** 이번 열을 골랐을 때 읽어 주는 글이다. */
export function spokenNow({ monthDay, name, mine, eatbid }: NowColumn): string {
  return [
    `${monthDay} 이번 공고`,
    ...(mine === null ? [] : [`${name ?? ''} 넣은 값 ${ratePercent(mine)}`]),
    ...(eatbid === null ? [] : [`${RECOMMENDED_NAME} ${ratePercent(eatbid)}`])
  ].join(', ');
}
