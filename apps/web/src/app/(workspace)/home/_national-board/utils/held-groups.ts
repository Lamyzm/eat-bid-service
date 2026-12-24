/**
 * @module 책임: 목록을 읽는 동안 새로 들어온 묶음을 끼우지 않고 몇 건인지만 세는 규칙을 정한다. 어디까지 보였는지는 시각이 아니라 이미 보인 묶음으로 안다 —
 * 묶음의 시각은 수집 뒤 계산을 시작한 때라, 계산이 오래 걸린 결과는 먼저 보인 새 공고보다 이른 시각으로 나중에 온다.
 */
import type { IntakeFeedGroup } from '@/api/intake';

import { groupKey } from './present-feed';

type Arrived = Pick<IntakeFeedGroup, 'kind' | 'arrivedAt' | 'count'>;

export interface HeldGroups<Group> {
  readonly shown: readonly Group[];
  /** 기다리는 묶음의 건수 합이다. */
  readonly waiting: number;
}

/** 이미 보인 묶음과, 방금 목록에 붙은 건수다. */
export interface SeenGroups {
  readonly keys: ReadonlySet<string>;
  readonly added: number;
}

export const countOf = (groups: readonly Arrived[]) =>
  groups.reduce((sum, { count }) => sum + count, 0);

export function seenAll(groups: readonly Arrived[], added = 0): SeenGroups {
  return { keys: new Set(groups.map(groupKey)), added };
}

/**
 * 지금 그릴 목록이다. 목록의 날이 바뀌면(지난 날의 목록을 보는데 오늘 첫 소식이 들어옴) 보던 묶음이 새 목록에 하나도 없다. 읽는 중이면 보던 목록을 그대로 그린다.
 */
export function listToDraw<
  List extends { readonly listedDay: string; readonly groups: readonly unknown[] }
>(latest: List, drawn: List, reading: boolean): List {
  const isTurned = latest.listedDay !== drawn.listedDay && drawn.groups.length > 0;
  return reading && isTurned ? drawn : latest;
}

/** 이미 보인 묶음보다 앞에 새로 선 묶음은 기다리게 한다. 맨 뒤에 이어진 묶음은 더 이른 소식을 받은 것이라 그대로 보인다. */
export function splitHeld<Group extends Arrived>(
  groups: readonly Group[],
  { keys }: SeenGroups
): HeldGroups<Group> {
  const lastSeen = groups.findLastIndex((group) => keys.has(groupKey(group)));
  const isHeld = (group: Group, index: number) => index < lastSeen && !keys.has(groupKey(group));
  return {
    shown: groups.filter((group, index) => !isHeld(group, index)),
    waiting: countOf(groups.filter(isHeld))
  };
}

/** 지금 목록을 그리면 무엇까지 보인 것이 되는가다. 달라질 것이 없으면 받은 값을 그대로 돌려준다. */
export function settleSeen(
  groups: readonly Arrived[],
  seen: SeenGroups,
  reading: boolean
): SeenGroups {
  const { shown, waiting } = splitHeld(groups, seen);
  if (waiting > 0 && !reading) return seenAll(groups, waiting);
  const isNew = (group: Arrived) => !seen.keys.has(groupKey(group));
  if (!shown.some(isNew)) return seen;
  // 보였던 묶음이 하나도 없으면(빈 목록의 첫 소식, 다 읽은 뒤 날이 바뀐 목록) 모두 새 소식이다.
  return seenAll(shown, shown.every(isNew) ? countOf(shown) : 0);
}
