/**
 * @module 책임: 현황판 아래의 수집 글을 정한다. 마지막으로 수집을 마친 시각을 쓰고, 수집이 늦으면 어느 시각까지 반영했는지로 바꾼다. 얼마나 자주 수집하는지는 쓰지
 * 않는다.
 */
import type { IntakeStatusV1Response } from '@/api/intake';

import { LANE_NOUN, lateIntake } from '@/app/(workspace)/home/_utils/intake-mark';
import { sinceText } from '@/app/(workspace)/home/_utils/national-days';
import { compareInstants } from '@/shared/lib/instant-clock';

export type CollectedText =
  | { readonly kind: 'collected'; readonly at: string }
  | { readonly kind: 'late'; readonly sentence: string };

/** 두 갈래 가운데 나중에 마친 쪽이다. 표지를 못 읽었거나 기록이 없으면 null이다. */
function lastCollected({ notices, results }: IntakeStatusV1Response): string | null {
  const ends = [notices.lastPublishedAt, results.lastPublishedAt].filter((at) => at !== null);
  return ends.toSorted(compareInstants).at(-1) ?? null;
}

export function collectedText(marks: IntakeStatusV1Response | null): CollectedText {
  if (marks === null) return { kind: 'collected', at: '–' };
  const late = lateIntake(marks);
  if (late === null) {
    const last = lastCollected(marks);
    return { kind: 'collected', at: last === null ? '–' : sinceText(last, marks.asOf) };
  }
  const nouns = late.lanes.map((lane) => LANE_NOUN[lane]).join('와 ');
  return {
    kind: 'late',
    sentence:
      late.through === null
        ? `수집이 늦어 새 ${nouns}가 아직 반영되지 않았어요`
        : `수집이 늦어 ${late.through} 뒤 ${nouns}는 아직 없어요`
  };
}
