/** @module 책임: 학교에 넣은 업체 목록을 낙찰이 많은 순(같으면 자주 넣은 순)으로 세운다. */
import type { OrganizationBiddersRead } from '@/api/organizations';

import { firmNameOf } from './names';

export interface SchoolBidder {
  readonly party: string;
  readonly name: string;
  readonly bids: number;
  readonly wins: number;
  /** 하한 이상으로 넣은 공고 수다(낙찰 포함). 물어본 조회에만 있다. */
  readonly above: number | null;
}

export interface SchoolBidders {
  /** 센 공고 수다. */
  readonly notices: number;
  readonly firms: readonly SchoolBidder[];
}

export const NO_BIDDERS: SchoolBidders = { notices: 0, firms: [] };

/** 조회의 `select`에 그대로 준다(`roundsIn`과 같은 까닭). */
export function biddersIn(found: OrganizationBiddersRead): SchoolBidders {
  return found.kind === 'bidders' ? presentBidders(found.response) : NO_BIDDERS;
}

export function presentBidders(
  response: Extract<OrganizationBiddersRead, { kind: 'bidders' }>['response']
): SchoolBidders {
  return {
    notices: response.meta.auctionCount,
    firms: response.bidders
      .map(({ supplierPartyId, name, bidCount, wonCount, aboveFloorCount }) => ({
        party: supplierPartyId,
        name: firmNameOf(name),
        bids: bidCount,
        wins: wonCount,
        above: aboveFloorCount ?? null
      }))
      .toSorted((left, right) => right.wins - left.wins || right.bids - left.bids)
  };
}
