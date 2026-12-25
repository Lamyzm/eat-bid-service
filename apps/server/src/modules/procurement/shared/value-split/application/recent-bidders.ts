/**
 * @module 책임: 번호 순서에서 앞에 둘 사업장, 곧 최근 1년 그 공고의 지역·품목에 넣은 사업장을 정한다(ADR 0142 결정 4).
 *
 * 창의 끝은 처음 배정하는 시각이고 그 시각은 배정 줄에 남는다. 배정한 뒤의 투찰은 이미 정한 번호를 바꾸지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { WorkspaceBusinessRecord } from "../../../application/decide-learned-pick";
import { KST_TIME_ZONE } from "../../../domain/kst-month";
import type { ValueSplitStore } from "./value-split-store";

/** 공고마다 최근에 넣은 업체다. */
export type RecentBidders = ReadonlyMap<bigint, ReadonlySet<bigint>>;

/** 사업장이 하나거나 새로 배정할 공고가 없으면 순서가 필요 없어 읽지 않는다. */
export async function readRecentBidders(
  store: Pick<ValueSplitStore, "recentBidders">,
  transaction: TransactionHandle,
  input: { readonly businesses: readonly WorkspaceBusinessRecord[]; readonly auctionAttemptIds: readonly bigint[]; readonly asOf: Temporal.Instant },
): Promise<RecentBidders> {
  const { businesses, auctionAttemptIds, asOf } = input;
  const supplierPartyIds = [...new Set(businesses.flatMap((business) => business.supplierPartyId ?? []))];
  if (businesses.length < 2 || auctionAttemptIds.length === 0 || supplierPartyIds.length === 0) return new Map();
  const openedFrom = asOf.toZonedDateTimeISO(KST_TIME_ZONE).subtract({ years: 1 }).toInstant();
  return store.recentBidders(transaction, { auctionAttemptIds, supplierPartyIds, openedFrom, openedBefore: asOf });
}

/** 이 공고에서 앞 번호를 받을 등록 사업장이다. 아직 업체와 이어지지 않은 사업장은 지난 투찰을 몰라 들지 않는다. */
export function recentBusinessIds(
  businesses: readonly WorkspaceBusinessRecord[],
  bidders: ReadonlySet<bigint> | undefined,
): ReadonlySet<bigint> {
  return new Set(businesses.flatMap(({ registeredBusinessId, supplierPartyId }) =>
    supplierPartyId !== null && bidders?.has(supplierPartyId) === true ? [registeredBusinessId] : []));
}
