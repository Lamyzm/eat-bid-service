/** @module 책임: 지역마다 받을 고객 사업장 수의 기본값과 지금 쓰는 수를 정하는 규칙을 소유한다(ADR 0146 결정 6). */

/** 운영자가 수를 정하지 않은 지역에 쓰는 수다(PDR-0044 결정 4). */
export const DEFAULT_AREA_CAPACITY = 5;

/** `decided`가 null이면 운영자가 정한 적이 없는 지역이다. */
export function capacityInUse(decided: number | null): number {
  return decided ?? DEFAULT_AREA_CAPACITY;
}
