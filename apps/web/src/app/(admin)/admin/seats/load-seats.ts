/**
 * @module 책임: 자리 화면의 첫 자료를 서버에서 읽는다 — 자리 목록, 이용 중인데 맡은 지역이 없는 고객, 고객을 고르고 들어왔으면 그 고객의 이름과 최근 1년에
 * 투찰한 지역마다 사업장 수다.
 * 투찰한 지역은 domain 규칙으로 모은다. 그 규칙을 브라우저 묶음에 싣지 않게 여기서 계산한다.
 */
import type { OperatorCustomerListRead, OperatorSeatsRead } from '@/api/operator';
import {
  getOperatorSeatCustomerFromServer,
  listOperatorCustomersFromServer,
  listOperatorSeatsFromServer
} from '@/api/operator/server';
import { seatAreaParts, seatSidoName } from '@/app/(admin)/admin/_utils/seat-names';

import { UNPLACED_QUERY } from './_unplaced/utils/present-unplaced';
import { pastBidAreas } from './_utils/past-bid-areas';
import type { PickedCustomer } from './_utils/picked-customer';

type SeatsResponse = Extract<OperatorSeatsRead, { readonly kind: 'seats' }>['response'];

export type SeatsLoad =
  | {
      readonly kind: 'seats';
      readonly initial: OperatorSeatsRead;
      /** 읽지 못하면 null이다. 화면이 그 띠만 다시 읽는다. */
      readonly unplaced: OperatorCustomerListRead | null;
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
  const [initial, unplaced, customer] = await Promise.all([
    listOperatorSeatsFromServer(),
    // 이 목록 하나 때문에 자리 표까지 못 여는 일이 없게 한다.
    listOperatorCustomersFromServer(UNPLACED_QUERY).catch(() => null),
    workspaceId === null ? null : getOperatorSeatCustomerFromServer(workspaceId)
  ]);
  if (customer?.kind === 'not-found') return { kind: 'customer-not-found' };
  return {
    kind: 'seats',
    initial,
    unplaced,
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
  for (const { sido, areas } of seats.areaGroups) {
    const area = areas.find((candidate) => candidate.codeValueId === areaCodeValueId);
    if (area !== undefined) return `${seatSidoName(sido)} ${seatAreaParts(area).name}`;
  }
  return '';
}
