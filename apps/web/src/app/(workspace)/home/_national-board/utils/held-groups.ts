/**
 * @module 책임: 목록을 읽는 동안 새로 들어온 묶음을 끼우지 않고 몇 건인지만 세는 규칙을 정한다. 어디까지 보였는지는 시각 하나(`seen`)로 안다 — 묶음은 늦게
 * 들어온 것부터 서고 같은 시각의 묶음은 함께 들어온다.
 */
import type { IntakeFeedGroup } from '@/api/intake';

import { compareInstants } from '@/shared/lib/instant-clock';

type Arrived = Pick<IntakeFeedGroup, 'arrivedAt' | 'count'>;

export interface HeldGroups<Group> {
  readonly shown: readonly Group[];
  /** 기다리는 묶음의 건수 합이다. */
  readonly waiting: number;
}

/** 목록에서 가장 늦게 들어온 시각이다. 빈 목록은 null이다. */
export function newestOf(groups: readonly Arrived[]): string | null {
  return groups[0]?.arrivedAt ?? null;
}

export function splitHeld<Group extends Arrived>(
  groups: readonly Group[],
  seen: string | null
): HeldGroups<Group> {
  const isHeld = ({ arrivedAt }: Group) => seen !== null && compareInstants(arrivedAt, seen) > 0;
  return {
    shown: groups.filter((group) => !isHeld(group)),
    waiting: groups.filter(isHeld).reduce((sum, { count }) => sum + count, 0)
  };
}
