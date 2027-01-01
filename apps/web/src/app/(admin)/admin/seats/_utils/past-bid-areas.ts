/**
 * @module 책임: 고객의 사업장이 최근 12달에 투찰한 지역을 자리 지역마다 사업장 수로 모은다(#1600).
 *
 * 투찰한 지역은 참가제한지역 코드이고 자리는 그보다 큰 단위일 수 있다(부산의 구 → 부산 전체). 어느 자리에 드는지는 자리에 넣는 서버와 같은 domain
 * 규칙으로 정한다. domain 코드를 쓰므로 서버의 로더만 부른다.
 */
import { seatAreaCodeOf } from '@eatbid/domain';

import type { OperatorBusinessArea, OperatorSeatsV1Response } from '@/api/operator';

import type { PickedCustomer } from './picked-customer';

/**
 * 최근 12달에 투찰한 사업장이 많은 자리 지역부터다. 도 `전체`로 열린 공고만 넣은 사업장은 어느 시군구인지 알 수 없어 세지 않는다. 운영자가 손으로 정한
 * 지역(`operator`)은 투찰한 기록이 아니라서 뺀다.
 */
export function pastBidAreas(
  seats: Pick<OperatorSeatsV1Response, 'areaGroups'>,
  businesses: readonly OperatorBusinessArea[]
): PickedCustomer['pastBidAreas'] {
  const areas = seats.areaGroups.flatMap((group) => group.areas);
  const idOf = new Map(areas.map((area) => [area.code, area.codeValueId]));
  const counts = new Map<string, number>();
  for (const business of businesses) {
    if (business.source !== 'past-bids') continue;
    const seatIds = new Set(
      business.eligibilityAreas.flatMap((area) => idOf.get(seatAreaCodeOf(area.code) ?? '') ?? [])
    );
    for (const id of seatIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const order = new Map(areas.map((area, index) => [area.codeValueId, index]));
  return [...counts]
    .map(([areaCodeValueId, businessCount]) => ({ areaCodeValueId, businessCount }))
    .toSorted(
      (left, right) =>
        right.businessCount - left.businessCount ||
        (order.get(left.areaCodeValueId) ?? 0) - (order.get(right.areaCodeValueId) ?? 0)
    );
}
