/** @module 책임: 펼친 업체 기록의 표를 만든다 — 최근 공고마다의 열, 업체마다의 줄, 그 공고에서의 등수. */
import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { placeOf, pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export type FirmSort = 'wins' | 'bids';

/** 표에 세우는 공고 수의 끝이다. */
export const RANKED_NOTICES = 12;
/** 내 사업장을 뺀 업체 수의 끝이다. */
const OTHERS = 22;
/** 내 사업장이 이보다 많으면 맨 위에 모으지 않고 제 순서에 둔다. */
const OWN_ON_TOP = 3;

export type FirmPlace =
  | { readonly kind: 'absent' }
  | { readonly kind: 'low' }
  /** 명단이나 하한을 모르는 공고라 등수를 매길 수 없다. */
  | { readonly kind: 'unknown' }
  /** 1등이라고 낙찰은 아니다. 낙찰은 서버가 준 업체로만 말한다. */
  | { readonly kind: 'place'; readonly place: number; readonly won: boolean };

export interface FirmColumn {
  readonly auctionId: string;
  /** `11월` */
  readonly month: string;
  /** 읽어 주기에 쓰는 `11월 20일`이다. */
  readonly day: string;
  /** 품목이 여럿이면 어느 품목인지 달 아래에 적는다. */
  readonly item: string | null;
}

export interface FirmRow extends SchoolBidder {
  readonly mine: boolean;
  /** 열의 차례와 같다. */
  readonly places: readonly FirmPlace[];
}

export function firmColumns(rounds: readonly Round[], several: boolean): readonly FirmColumn[] {
  return rounds.map(({ auctionId, month, monthDay, items }) => ({
    auctionId,
    month: `${month}월`,
    day: monthDay,
    item: several ? itemText(items) : null
  }));
}

export function firmPlace(round: Round, party: string): FirmPlace {
  if (round.points === null) return { kind: 'unknown' };
  const rate = pointOf(round, party);
  if (rate === null) return { kind: 'absent' };
  const place = placeOf(rate, round, party);
  if (place === null) return { kind: 'unknown' };
  return place === 0 ? { kind: 'low' } : { kind: 'place', place, won: round.win?.party === party };
}

const ORDERS: Record<FirmSort, (left: SchoolBidder, right: SchoolBidder) => number> = {
  wins: (left, right) => right.wins - left.wins || right.bids - left.bids,
  bids: (left, right) => right.bids - left.bids || right.wins - left.wins
};

/** 표에 설 업체다. 내 사업장은 몇 등이든 빠지지 않는다. */
export function listedFirms(
  firms: readonly SchoolBidder[],
  businesses: readonly OwnBusiness[],
  sort: FirmSort
): readonly (SchoolBidder & { readonly mine: boolean })[] {
  const parties = new Set(businesses.map(({ supplierPartyId }) => supplierPartyId));
  const all = firms
    .map((firm) => ({ ...firm, mine: parties.has(firm.party) }))
    .toSorted(ORDERS[sort]);
  const own = all.filter(({ mine }) => mine);
  const others = all.filter(({ mine }) => !mine).slice(0, OTHERS);
  return own.length > OWN_ON_TOP ? [...own, ...others].toSorted(ORDERS[sort]) : [...own, ...others];
}

export function firmRows(
  firms: ReturnType<typeof listedFirms>,
  rounds: readonly Round[]
): readonly FirmRow[] {
  return firms.map((firm) => ({
    ...firm,
    places: rounds.map((round) => firmPlace(round, firm.party))
  }));
}
