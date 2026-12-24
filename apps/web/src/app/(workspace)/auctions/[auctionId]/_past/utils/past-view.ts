/**
 * @module 책임: 펼친 지난 낙찰 칸에서 사람이 고른 것 — 날짜순과 공고 비교, 품목과 건수, 비교할 공고, 세로축, 켠 줄, 더한 업체 — 의 꼴과 바꾸는 규칙을 갖는다. 화면은
 * 고른 것을 그대로 넘기고 규칙을 다시 적지 않는다.
 */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export const RECENT_COUNT = 12;
export const COMPARE_MAX = 5;
const COMPARE_START = 3;
/** 색을 가릴 수 있는 만큼만 더한다. 넘치면 먼저 더한 업체가 빠진다. */
export const ADDED_MAX = 3;

/** 품목을 못 읽은 공고도 한 갈래로 고른다. */
export type ItemPick = AuctionItemAtom | 'unknown';

export interface AddedFirm {
  readonly party: string;
  readonly name: string;
  /** 더한 업체의 색 차례다. 다른 업체를 빼도 남은 업체의 색은 그대로다. */
  readonly tone: number;
}

export interface PastView {
  readonly mode: 'time' | 'compare';
  /** 비어 있으면 전체 품목이다. */
  readonly items: readonly ItemPick[];
  readonly recent: boolean;
  /** 아직 고르지 않았으면 null이고 최근 3건이다. */
  readonly compared: readonly string[] | null;
  readonly offset: boolean;
  readonly joined: boolean;
  /** 사람이 켜거나 끈 줄만 담는다. 나머지는 줄마다의 처음 값을 따른다. */
  readonly shown: Readonly<Record<string, boolean>>;
  readonly added: readonly AddedFirm[];
  /** 고른 공고다. 보이는 공고에 없으면 가장 최근 공고가 대신한다. */
  readonly picked: string | null;
}

export function firstView(items: readonly AuctionItemAtom[]): PastView {
  return {
    mode: 'time',
    items,
    recent: true,
    compared: null,
    offset: false,
    joined: true,
    shown: {},
    added: [],
    picked: null
  };
}

export function comparedOf(view: PastView, rounds: readonly Round[]): readonly string[] {
  return view.compared ?? rounds.slice(-COMPARE_START).map(({ auctionId }) => auctionId);
}

/** 날짜순에서 보던 공고를 비교에 넣어 데려간다. 자리가 없으면 가장 앞의 공고가 빠진다. */
export function toCompare(
  view: PastView,
  rounds: readonly Round[],
  active: string | null
): PastView {
  const compared = comparedOf(view, rounds);
  return {
    ...view,
    mode: 'compare',
    compared:
      active === null || compared.includes(active)
        ? compared
        : [...compared.slice(-(COMPARE_MAX - 1)), active]
  };
}

/** 하나는 남기고, 다섯 건을 넘기지 않는다. */
export function toggleCompared(compared: readonly string[], auctionId: string): readonly string[] {
  if (!compared.includes(auctionId))
    return compared.length >= COMPARE_MAX ? compared : [...compared, auctionId];
  return compared.length === 1 ? compared : compared.filter((id) => id !== auctionId);
}

export function toggleItem(items: readonly ItemPick[], item: ItemPick): readonly ItemPick[] {
  return items.includes(item) ? items.filter((each) => each !== item) : [...items, item];
}

export function toggleAdded(
  added: readonly AddedFirm[],
  party: string,
  name: string
): readonly AddedFirm[] {
  if (added.some((firm) => firm.party === party))
    return added.filter((firm) => firm.party !== party);
  const kept = added.slice(-(ADDED_MAX - 1));
  const tone = Array.from({ length: ADDED_MAX }, (_, index) => index).find(
    (index) => !kept.some((firm) => firm.tone === index)
  );
  return [...kept, { party, name, tone: tone ?? 0 }];
}

export function hasItem(round: Round, items: readonly ItemPick[]): boolean {
  if (items.length === 0) return true;
  return round.items.length === 0
    ? items.includes('unknown')
    : round.items.some((item) => items.some((pick) => pick === item));
}
