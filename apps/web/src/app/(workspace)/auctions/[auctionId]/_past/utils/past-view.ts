/**
 * @module 책임: 펼친 지난 낙찰 칸에서 사람이 고른 것 — 날짜순과 공고 비교, 품목과 건수, 비교할 공고, 세로축, 켠 줄, 더한 업체 — 의 꼴과 바꾸는 규칙을 갖는다. 화면은
 * 고른 것을 그대로 넘기고 규칙을 다시 적지 않는다.
 */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import type { ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { instantMilliseconds } from '@/shared/lib/instant-clock';

export const RECENT_COUNT = 12;
export const COMPARE_MAX = 5;
const COMPARE_START = 3;
/** 색을 가릴 수 있는 만큼만 더한다. 넘치면 먼저 더한 업체가 빠진다. */
export const ADDED_MAX = 3;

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
  /** 아직 고르지 않았으면 null이고 이 공고와 그 앞뒤 3건이다. 이 공고의 낙찰이 없으면 최근 3건이다. */
  readonly compared: readonly string[] | null;
  readonly offset: boolean;
  readonly joined: boolean;
  /** 사람이 켜거나 끈 줄만 담는다. 나머지는 줄마다의 처음 값을 따른다. */
  readonly shown: Readonly<Record<string, boolean>>;
  readonly added: readonly AddedFirm[];
  /** 고른 공고다. 보이는 공고에 없으면 지금 연 공고, 그것도 없으면 가장 최근 공고가 대신한다. */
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

/** 사람이 켜거나 끈 줄이면 그대로, 아니면 그 줄의 처음 값이다. */
export function lineShown(shown: PastView['shown'], key: string, first: boolean): boolean {
  return shown[key] ?? first;
}

export function comparedOf(
  view: Pick<PastView, 'compared'>,
  rounds: readonly Round[],
  openId: string
): readonly string[] {
  return (
    view.compared ?? roundsAround(rounds, openId, COMPARE_START).map(({ auctionId }) => auctionId)
  );
}

/** 비교에서는 고른 공고를, 날짜순에서는 낙찰이 나온 공고를 세운다. */
export function shownRounds(
  { mode, recent }: Pick<PastView, 'mode' | 'recent'>,
  {
    compared,
    awarded,
    everyAwarded,
    openId
  }: {
    readonly compared: readonly string[];
    readonly awarded: readonly Round[];
    readonly everyAwarded: readonly Round[];
    readonly openId: string;
  }
): readonly Round[] {
  if (mode === 'compare')
    return everyAwarded.filter(({ auctionId }) => compared.includes(auctionId));
  return recent ? roundsAround(awarded, openId, RECENT_COUNT) : awarded;
}

/** 지금 연 공고의 앞뒤를 세우느라 가장 최근 공고가 빠졌다. 이때는 `최근`이라고 부르지 않는다. */
export function isAroundOpen(rounds: readonly Round[], openId: string): boolean {
  return roundsAround(rounds, openId, RECENT_COUNT).at(-1) !== rounds.at(-1);
}

/**
 * 접힌 그림에 세울 공고다. 낙찰이 났고 명단의 값까지 온 공고만 세운다 — 값이 오지 않은 공고가 끼면 아무도 넣지 않은 것처럼 보인다. 명단의 값이 하나도 오지 않았으면
 * 낙찰값만으로 세운다.
 */
export function faceRounds(rounds: readonly Round[], openId: string): readonly Round[] {
  const awarded = rounds.filter(({ win }) => win !== null);
  const listed = awarded.filter(({ points }) => points !== null);
  return roundsAround(listed.length === 0 ? awarded : listed, openId, RECENT_COUNT);
}

/**
 * 지금 연 공고가 지난 공고 가운데 하나면 개찰이 가까운 공고를, 아니면 최근 공고를 자리만큼 고른다. 가까운 차례는 서버가 명단의 값을 실을 회차를 고르는 차례와
 * 같다(같은 거리면 늦게 개찰한 공고부터). 다르면 접힌 그림과 펼친 그림에 서로 다른 공고가 선다.
 */
export function roundsAround(
  rounds: readonly Round[],
  openId: string,
  room: number
): readonly Round[] {
  const open = rounds.find(({ auctionId }) => auctionId === openId);
  if (rounds.length <= room) return rounds;
  if (open === undefined) return rounds.slice(-room);
  const openedAt = instantMilliseconds(open.openedAt);
  const near = rounds
    .map((round) => ({ round, far: Math.abs(instantMilliseconds(round.openedAt) - openedAt) }))
    .toReversed()
    .toSorted((left, right) => left.far - right.far)
    .slice(0, room)
    .map(({ round }) => round);
  return rounds.filter((round) => near.includes(round));
}

/** 날짜순에서 보던 공고를 비교에 넣어 데려간다. 자리가 없으면 가장 앞의 공고가 빠진다. */
export function toCompare(
  view: PastView,
  rounds: readonly Round[],
  { openId, active }: { readonly openId: string; readonly active: string | null }
): PastView {
  const compared = comparedOf(view, rounds, openId);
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

/** 고를 차례대로 찾아 처음 보이는 공고의 자리다. 하나도 보이지 않으면 가장 최근 공고다. */
export function shownIndexOf(
  rounds: readonly Round[],
  ...wanted: readonly (string | null)[]
): number {
  for (const id of wanted) {
    const index = rounds.findIndex(({ auctionId }) => auctionId === id);
    if (index !== -1) return index;
  }
  return rounds.length - 1;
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
