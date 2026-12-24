/**
 * @module 책임: 읽지 못한 갈래를 언제까지 수집했는지 말할 글(`마지막 수집 어제 18:30`)을 정한다. 화면이 담은 수집만 센다. 얼마나 자주, 언제 수집하는지는 쓰지 않는다.
 */
import type { IntakeStatusV1Response } from '@/api/intake';
import type { IntakeNoun } from '@/capabilities/live-intake';
import { compareInstants } from '@/shared/lib/instant-clock';

import { LANE_NOUN, reachedOf, type IntakeLane } from './intake-mark';
import { sinceText } from './national-days';

export interface LastCollected {
  /** 다른 갈래는 더 나중에 수집했을 때만 붙이는 갈래 이름이다. 이름이 없으면 전체의 마지막 수집이다. */
  readonly noun: IntakeNoun | null;
  readonly at: string;
}

function latest(instants: readonly (string | null | undefined)[]): string | null {
  return (
    instants
      .filter((at) => at != null)
      .toSorted(compareInstants)
      .at(-1) ?? null
  );
}

/**
 * `lanes`의 마지막 수집이다. 시각을 모르거나 물은 갈래가 없으면 null이다. 이름 없이 이른 시각만 쓰면 방금 수집한 다른 갈래까지 그때 멈춘 것으로 읽힌다.
 */
export function lastCollected(
  marks: IntakeStatusV1Response | null,
  lanes: readonly IntakeLane[]
): LastCollected | null {
  if (marks === null) return null;
  const reached = reachedOf(marks);
  const last = latest(lanes.map((lane) => reached[lane]));
  const overall = latest(Object.values(reached));
  if (last === null || overall === null) return null;
  const at = sinceText(last, marks.asOf);
  const [lane] = lanes;
  const isOverall = at === sinceText(overall, marks.asOf);
  return { noun: isOverall || lane === undefined ? null : LANE_NOUN[lane], at };
}
