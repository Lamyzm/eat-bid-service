/** @module 책임: 고객이 든 자리 목록을 지역마다 한 줄로 모으고 품목을 정해진 차례로 나란히 적는다(#1600). */
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';

import type { OperatorAccountSeatsV1Response } from '@/api/operator';
import { seatAreaText } from '@/app/(admin)/admin/_utils/seat-names';

type AccountSeats = OperatorAccountSeatsV1Response['seats'];

export interface AssignedArea {
  readonly areaCodeValueId: string;
  /** `경남 김해시` */
  readonly name: string;
  /** `육류, 가금류` */
  readonly items: string;
}

/** 지역 차례는 서버가 준 그대로다. */
export function assignedAreas(seats: AccountSeats): readonly AssignedArea[] {
  const byArea = new Map<string, { readonly name: string; readonly items: Set<string> }>();
  for (const { area, item } of seats) {
    const own = byArea.get(area.codeValueId) ?? { name: seatAreaText(area), items: new Set() };
    own.items.add(item);
    byArea.set(area.codeValueId, own);
  }
  return [...byArea].map(([areaCodeValueId, { name, items }]) => ({
    areaCodeValueId,
    name,
    items: AUCTION_ITEM_ATOMS.filter((item) => items.has(item)).join(', ')
  }));
}
