/**
 * @module 책임: 자리 화면의 첫 자료를 서버에서 읽는다 — 자리 목록과, 고객을 고르고 들어왔으면 그 고객의 이름과 최근 1년에 투찰한 지역마다 사업장 수다.
 *
 * 투찰한 지역은 참가제한지역 코드이고 자리는 그보다 큰 단위일 수 있다(부산의 구 → 부산 전체). 어느 자리에 드는지는 자리에 넣는 서버와 같은 domain
 * 규칙으로 정한다. 그 규칙을 브라우저 묶음에 싣지 않게 여기서 계산한다.
 */
import { seatAreaCodeOf } from '@eatbid/domain';

import type { OperatorSeatCustomerRead, OperatorSeatsRead } from '@/api/operator';
import {
  getOperatorSeatCustomerFromServer,
  listOperatorSeatsFromServer
} from '@/api/operator/server';
import { seatAreaText } from '@/app/(admin)/admin/_utils/seat-names';

import type { PickedCustomer } from './_utils/picked-customer';

type SeatsResponse = Extract<OperatorSeatsRead, { readonly kind: 'seats' }>['response'];
type SeatCustomer = Extract<OperatorSeatCustomerRead, { readonly kind: 'customer' }>;

export type SeatsLoad =
  | {
      readonly kind: 'seats';
      readonly initial: OperatorSeatsRead;
      readonly customer: PickedCustomer | null;
      /** 주소가 지역을 짚었으면 찾는 칸에 처음부터 적어 둘 그 지역의 이름이다. */
      readonly initialQuery: string;
    }
  | { readonly kind: 'customer-not-found' };

export async function loadSeats({
  workspaceId,
  areaCodeValueId
}: {
  readonly workspaceId: string | null;
  readonly areaCodeValueId: string | null;
}): Promise<SeatsLoad> {
  const [initial, customer] = await Promise.all([
    listOperatorSeatsFromServer(),
    workspaceId === null ? null : getOperatorSeatCustomerFromServer(workspaceId)
  ]);
  if (customer?.kind === 'not-found') return { kind: 'customer-not-found' };
  return {
    kind: 'seats',
    initial,
    customer:
      workspaceId === null || customer?.kind !== 'customer' || initial.kind === 'forbidden'
        ? null
        : {
            workspaceId,
            name: customer.name,
            pastBidAreas: pastBidAreas(initial.response, customer.businessAreas)
          },
    initialQuery: initial.kind === 'seats' ? areaQuery(initial.response, areaCodeValueId) : ''
  };
}

/** 자리로 고를 수 없는 지역이면 빈 글이다. 없는 이름을 적어 두면 표가 비어 보인다. */
function areaQuery(seats: SeatsResponse, areaCodeValueId: string | null): string {
  const area = seats.areaGroups
    .flatMap((group) => group.areas)
    .find((candidate) => candidate.codeValueId === areaCodeValueId);
  return area === undefined ? '' : seatAreaText(area);
}

/**
 * 최근 12달에 투찰한 사업장이 많은 자리 지역부터다. 도 `전체`로 열린 공고만 넣은 사업장은 어느 시군구인지 알 수 없어 세지 않는다. 운영자가 손으로 정한
 * 지역(`operator`)은 투찰한 기록이 아니라서 뺀다.
 */
export function pastBidAreas(
  seats: Pick<SeatsResponse, 'areaGroups'>,
  businesses: SeatCustomer['businessAreas']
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
