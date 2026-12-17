/**
 * @module 책임: 사업장 목록과 공고 값 칸 응답(`getMyAuctionBidValues`)을 오른쪽 값 칸 표시 모델로 옮기고, 계산 시각을 `어제 21:10 계산` 꼴로
 * 쓴다. 값 칸 갈래는 값 칸 entity의 `presentBidValue`가 서버 union과 1:1로 옮긴다.
 */
import type { MyAuctionBidValuesV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { presentBidValue } from '@/entities/bid-value-cell/utils/present-bid-value';

import {
  kstClock,
  kstDate,
  kstMonthDay
} from '@/app/(workspace)/auctions/[auctionId]/_utils/kst-time';
import type { BusinessRef } from '@/app/(workspace)/auctions/[auctionId]/_utils/my-businesses';
import type { RailBusiness, ValueRailView } from './value-rail-view';

/** 계산 시각 글이다. 오늘·어제는 낱말로, 그 앞은 날짜로 쓴다. */
export function computedText(computedAt: string, asOf: string): string {
  const day = Temporal.PlainDate.from(kstDate(computedAt));
  const today = Temporal.PlainDate.from(kstDate(asOf));
  const days = today.since(day).days;
  const when = days === 0 ? '오늘' : days === 1 ? '어제' : kstMonthDay(computedAt);
  return `${when} ${kstClock(computedAt)} 계산`;
}

export function presentValueRail(
  businesses: readonly BusinessRef[],
  values: MyAuctionBidValuesV1Response
): ValueRailView {
  if (businesses.length === 0) return { kind: 'no-business' };
  if (values.state === 'not-open') return { kind: 'closed' };
  const cells = new Map(values.cells.map((entry) => [entry.registeredBusinessId, entry.cell]));
  const rows: RailBusiness[] = businesses.flatMap((business) => {
    const cell = cells.get(business.businessId);
    return cell === undefined
      ? []
      : [{ businessId: business.businessId, name: business.name, cell: presentBidValue(cell) }];
  });
  return {
    kind: 'values',
    // 값이 나오는 사업장을 먼저 둔다. 같은 무리 안은 등록 순서다.
    businesses: rows.toSorted(
      (left, right) => Number(right.cell.kind === 'value') - Number(left.cell.kind === 'value')
    ),
    computedText: values.computedAt === null ? null : computedText(values.computedAt, values.asOf)
  };
}
