/** @module 책임: 계정의 사업장 칸 수를 새로 저장할지와 어떤 값으로 저장할지 정하는 규칙을 소유한다(ADR 0146 결정 2). */

/** 칸 수를 정할 때 보는 두 수다. `slots`가 null이면 운영자가 정한 적이 없는 계정이다. */
export interface BusinessSlotStanding {
  readonly slots: number | null;
  readonly activeBusinessCount: number;
}

/**
 * 이용권을 새로 줄 때 저장할 칸 수다. null이면 저장할 것이 없다.
 *
 * 운영자가 값을 보내지 않았고 정한 적도 없으면 등록된 사업장 수로 정한다. 0곳인 계정도 1칸으로 시작한다 — 0칸은 첫 등록이 곧 칸 초과라는 뜻이 된다.
 * 이미 정한 칸 수는 등록된 사업장 수가 달라졌어도 바꾸지 않는다.
 */
export function slotsToSaveOnGrant(standing: BusinessSlotStanding, requested: number | undefined): number | null {
  const next = requested ?? standing.slots ?? Math.max(1, standing.activeBusinessCount);
  return next === standing.slots ? null : next;
}
