/**
 * @module 책임: 결과가 나온 공고의 사업장 칸마다 넣은 값과 등수를 정하고, 하한 위와 하한미달이 몇 곳인지 센다. 넣지 않은 사업장은 마감 전에 받은 추천과 함께 자리에 남겨,
 * 빠진 칸을 등록하지 않은 사업장으로 읽지 않게 한다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

import type { BusinessCell } from '@/app/(workspace)/auctions/[auctionId]/_utils/business-cells';
import { receivedOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { rateDigits, rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { ownRowIn, type RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { resultTextOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/standing';
import { wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';

type Opened = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>;

export function resultCells(
  outcome: Opened,
  roster: readonly RosterRow[],
  businesses: readonly OwnBusiness[]
): readonly BusinessCell[] {
  const bids = new Map(outcome.rows.map(({ businessId, bid }) => [businessId, bid]));
  return businesses.map(({ businessId, name }): BusinessCell => {
    const own = ownRowIn(roster, businessId);
    const bid = bids.get(businessId) ?? null;
    const rate = own?.rate ?? (bid === null ? null : rateOf(bid.rate.value));
    const amount = own === null ? (bid?.amount.amount ?? null) : own.amount;
    const text = resultTextOf(outcome, businessId, roster)?.text ?? null;
    const received = receivedOf(outcome, businessId);
    if (received !== null && text !== null)
      return {
        businessId,
        name,
        main: { kind: 'value', text: rateDigits(received.rate) },
        note: { text, tone: 'received' },
        suggested: null,
        amount: wonText(received.amount),
        copy: null
      };
    return {
      businessId,
      name,
      main:
        rate === null
          ? { kind: 'none', reason: '결과 모름' }
          : { kind: 'value', text: rateDigits(rate) },
      note:
        own?.won === true
          ? { text: '낙찰', tone: 'won' }
          : text === null
            ? null
            : { text, tone: 'plain' },
      suggested: null,
      amount: amount === null ? null : wonText(amount),
      copy: null
    };
  });
}

/** 하한을 모르면 위아래를 셀 수 없다. */
export function resultTally(roster: readonly RosterRow[], hasFloor: boolean): string | null {
  const own = new Set(
    roster.flatMap(({ businessId }) => (businessId === null ? [] : [businessId]))
  );
  if (!hasFloor || own.size === 0) return null;
  const below = [...own].filter((businessId) => ownRowIn(roster, businessId)?.low === true).length;
  const above = own.size - below;
  return [
    above === 0 ? null : `하한 위 ${formatCount(above, '곳')}`,
    below === 0 ? null : `하한미달 ${formatCount(below, '곳')}`
  ]
    .filter((part) => part !== null)
    .join(', ');
}
