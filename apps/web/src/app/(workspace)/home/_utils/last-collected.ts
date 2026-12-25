/**
 * @module 책임: 읽지 못한 갈래를 언제까지 수집했는지 말할 글(`마지막 수집 어제 18:30`)을 정한다. 화면이 담은 수집만 센다. 얼마나 자주, 언제 수집하는지는 쓰지 않는다.
 */
import type { IntakeStatusV1Response } from '@/api/intake';
import type { IntakeNoun } from '@/capabilities/live-intake';

import { LANE_NOUN, reachedOf, unreadLanes, type IntakeLane } from './intake-mark';
import { sinceTextAmong } from './national-days';

export interface LastCollected {
  /** 갈래 이름이다. 공고와 결과를 같은 때까지 수집했거나, 읽지 못한 갈래가 없어 나중 시각 하나만 쓰면 없다. */
  readonly noun: IntakeNoun | null;
  readonly at: string;
}

/**
 * `lanes`를 갈래마다 언제까지 수집했는지다. 공고와 결과의 시각이 다르면 묻지 않은 갈래가 있어도 이름을 붙인다. 수집이 통째로 멈춰도 두 시각은 몇 분씩 다르고, 이름 없이
 * 한쪽 시각만 쓰면 다른 쪽도 그때까지 수집한 것으로 읽힌다. 시각을 모르는 갈래는 뺀다. 그사이 다시 수집한 갈래도 뺀다. 새 건수를 읽는 동안 `–`에 머무는 갈래에 방금 수집한
 * 시각을 적으면, 그때까지 수집하고도 건수를 모른다는 말이 된다.
 */
export function lastCollected(
  marks: IntakeStatusV1Response | null,
  lanes: readonly IntakeLane[]
): readonly LastCollected[] {
  if (marks === null) return [];
  const reached = reachedOf(marks);
  const known = Object.values(reached).filter((through) => through != null);
  const nameOf = sinceTextAmong(known, marks.asOf);
  const textOf = (through: string | null | undefined) => (through == null ? null : nameOf(through));
  const unread = unreadLanes(marks);
  const times = lanes.flatMap((lane) => {
    if (!unread.includes(lane)) return [];
    const at = textOf(reached[lane]);
    return at === null ? [] : [{ noun: LANE_NOUN[lane], at }];
  });
  const [first] = times;
  const isShared =
    first !== undefined && Object.values(reached).every((through) => textOf(through) === first.at);
  return isShared ? [{ noun: null, at: first.at }] : times;
}
