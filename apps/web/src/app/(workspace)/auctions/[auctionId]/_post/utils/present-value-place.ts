/**
 * @module 책임: 개찰 뒤 값이 놓인 자리 그림의 표지(낙찰 값·내 값·개찰 당시 eatbid 값·다른 업체 값)와 가로 범위를 정한다. 범위는 하한선 −0.1 ~
 * +0.6%p를 기본으로 내 표지가 모두 들도록 넓히고, 다른 업체 값 중 범위 밖은 점 대신 건수로 센다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { formatBidValuePercent, formatCount, formatValuePercent } from '@/shared/lib/number-format';

import type { RosterEntry } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';
import {
  compareDecimal,
  fromUnits,
  toUnits
} from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { BusinessRef } from '@/app/(workspace)/auctions/[auctionId]/_utils/my-businesses';
import type { PlaceMark, ValuePlaceView } from './post-view';

type Opened = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>;

const SCALE = 4;
const BELOW = toUnits('0.1', SCALE);
const ABOVE = toUnits('0.6', SCALE);
const MARGIN = toUnits('0.02', SCALE);

function marksOf(businesses: readonly BusinessRef[], outcome: Opened): PlaceMark[] {
  const rows = new Map(outcome.rows.map((row) => [row.businessId, row]));
  return businesses.flatMap((business) => {
    const row = rows.get(business.businessId);
    if (row === undefined) return [];
    const marks: PlaceMark[] = [];
    if (row.bid !== null)
      marks.push({
        id: `mine-${business.businessId}`,
        kind: 'mine',
        businessId: business.businessId,
        number: business.number,
        name: business.name,
        rate: row.bid.rate.value,
        tail: `내 값 ${formatValuePercent(row.bid.rate.value)}`,
        under: row.result === 'below-floor'
      });
    // 넣은 값과 같은 eatbid 값은 같은 자리라 표지를 하나 더 두지 않는다. 이용권 밖 달이면 미리 계산해 둔 값을 같은 표지로 그린다 — 줄에 보인
    // 값이 그림에 없으면 한 화면 안에서 말이 어긋난다(#1150). 받은 값이 아니라 같음을 견주지 않았으므로 늘 그린다.
    const shownRate =
      row.shownValue.state === 'value'
        ? row.sameAsShown === true
          ? null
          : row.shownValue.value.rate.value
        : (row.beforePass?.value.rate.value ?? null);
    if (shownRate !== null)
      marks.push({
        id: `shown-${business.businessId}`,
        kind: 'shown',
        businessId: business.businessId,
        number: business.number,
        name: business.name,
        rate: shownRate,
        tail: `eatbid 값 ${formatBidValuePercent(shownRate)}`,
        under: false
      });
    return marks;
  });
}

export function presentValuePlace(input: {
  readonly businesses: readonly BusinessRef[];
  readonly outcome: Opened;
  readonly entries: readonly RosterEntry[];
}): ValuePlaceView | null {
  const floor = input.outcome.floor?.rate.value ?? null;
  if (floor === null) return null;
  const winning =
    input.outcome.outcome.state === 'awarded'
      ? (input.outcome.outcome.winning?.rate.value ?? null)
      : null;
  const marks = marksOf(input.businesses, input.outcome);
  const mineIds = new Set(
    input.businesses.flatMap((business) =>
      business.supplierPartyId === null ? [] : [business.supplierPartyId]
    )
  );
  let min = toUnits(floor, SCALE) - BELOW;
  let max = toUnits(floor, SCALE) + ABOVE;
  for (const rate of [...marks.map((mark) => mark.rate), ...(winning === null ? [] : [winning])]) {
    const units = toUnits(rate, SCALE);
    if (units - MARGIN < min) min = units - MARGIN;
    if (units + MARGIN > max) max = units + MARGIN;
  }
  const minText = fromUnits(min, SCALE);
  const maxText = fromUnits(max, SCALE);
  const others: string[] = [];
  let over = 0;
  let underCount = 0;
  for (const entry of input.entries) {
    if (entry.rate === null || entry.state === 'won' || mineIds.has(entry.supplierPartyId))
      continue;
    if (compareDecimal(entry.rate, maxText) > 0) over += 1;
    else if (compareDecimal(entry.rate, minText) < 0) underCount += 1;
    else others.push(entry.rate);
  }
  const parts = [
    ...(over === 0 ? [] : [`${formatValuePercent(maxText)} 넘는 ${formatCount(over, '곳')}`]),
    ...(underCount === 0
      ? []
      : [`${formatValuePercent(minText)} 아래 ${formatCount(underCount, '곳')}`])
  ];
  return {
    floor,
    floorText: formatValuePercent(floor),
    winning,
    winningText: winning === null ? null : formatValuePercent(winning),
    marks,
    others,
    axis: { min: minText, max: maxText },
    outsideText: parts.length === 0 ? null : `범위 밖 업체 · ${parts.join(' · ')}`
  };
}
