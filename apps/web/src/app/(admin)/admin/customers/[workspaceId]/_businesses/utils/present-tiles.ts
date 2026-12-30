/**
 * @module 책임: 고객 한 명의 사업장을 칸(등록한 사업장, 넘은 칸, 빈 칸)으로 옮기고 처음 고를 사업장을 정한다(PDR-0044). 칸은 등록한 차례로 차므로
 * 칸 수를 넘은 뒤쪽 사업장이 넘은 칸이다.
 */
import type { OperatorBusinessArea, OperatorCustomerBusiness } from '@/api/operator';
import {
  businessFlagsOf,
  type BusinessFlag
} from '@/app/(admin)/admin/customers/_utils/present-business';

export interface BusinessTile {
  readonly business: OperatorCustomerBusiness;
  readonly over: boolean;
  readonly flags: readonly BusinessFlag[];
}

type Areas = ReadonlyMap<string, OperatorBusinessArea> | null;

/** 빈 칸을 하나씩 그리는 최대 수다. 넘으면 `빈 칸 N` 하나로 줄인다. */
export const MAX_EMPTY_TILES = 6;

export function areaUnset(business: OperatorCustomerBusiness, areas: Areas): boolean {
  return areas?.get(business.registeredBusinessId)?.source === 'unset';
}

export function businessTilesOf(
  businesses: readonly OperatorCustomerBusiness[],
  slots: number | null,
  areas: Areas
): readonly BusinessTile[] {
  return businesses.map((business, index) => ({
    business,
    over: slots !== null && index >= slots,
    flags: [
      ...businessFlagsOf(business, () => null),
      ...(areaUnset(business, areas)
        ? [{ kind: 'caution' as const, text: '넣을 지역 정하지 않음' }]
        : [])
    ]
  }));
}

export function emptyCountOf(slots: number | null, used: number): number {
  return slots === null ? 0 : Math.max(0, slots - used);
}

/**
 * 판에 펼칠 사업장이다. 고른 사업장이 빠졌으면 처음으로 돌아가고, 할 일의 `넣을 지역` 링크로 왔으면 지역을 정하지 않은 첫 사업장을 연다.
 */
export function openBusinessOf(
  businesses: readonly OperatorCustomerBusiness[],
  picked: string | null,
  forArea: boolean,
  areas: Areas
): OperatorCustomerBusiness | undefined {
  return (
    businesses.find((business) => business.registeredBusinessId === picked) ??
    (forArea ? businesses.find((business) => areaUnset(business, areas)) : undefined) ??
    businesses[0]
  );
}
