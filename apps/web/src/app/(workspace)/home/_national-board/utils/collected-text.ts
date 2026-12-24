/**
 * @module 책임: 현황판 아래의 수집 글을 정한다. 마지막으로 수집을 마친 시각을 쓴다. 읽지 못한 갈래가 있으면 그 갈래의 시각을 쓰고, 수집이 늦으면 어느 시각까지
 * 반영했는지로 바꾼다. 얼마나 자주 수집하는지는 쓰지 않는다.
 */
import type { IntakeStatusV1Response } from '@/api/intake';

import {
  LANE_NOUN,
  lateLanes,
  unreadLanes,
  type LateLane
} from '@/app/(workspace)/home/_utils/intake-mark';
import { timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { lastCollected, type LastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import { kstDayOf, sinceText } from '@/app/(workspace)/home/_utils/national-days';
import { compareInstants } from '@/shared/lib/instant-clock';

export type CollectedText =
  /** 공고와 결과의 시각이 다르면 갈래마다 하나씩이다. */
  | { readonly kind: 'collected'; readonly times: readonly LastCollected[] }
  | { readonly kind: 'late'; readonly sentence: string };

const collected = (times: readonly LastCollected[]): CollectedText => ({
  kind: 'collected',
  times
});

/** 시각을 모르는 자리다. */
const UNKNOWN = '–';

/** 두 갈래 가운데 나중에 마친 쪽이다. 기록이 없으면 null이다. */
function lastPublished({ notices, results }: IntakeStatusV1Response): string | null {
  const ends = [notices.lastPublishedAt, results.lastPublishedAt].filter((at) => at !== null);
  return ends.toSorted(compareInstants).at(-1) ?? null;
}

export function collectedText(marks: IntakeStatusV1Response | null): CollectedText {
  if (marks === null) return collected([{ noun: null, at: UNKNOWN }]);
  const late = lateLanes(marks);
  if (late.length > 0) return { kind: 'late', sentence: lateSentence(late, marks.asOf) };
  // 두 갈래 가운데 나중 시각을 쓰면 `새 공고 –` 가까이에 방금 수집한 결과의 시각이 선다.
  const unread = unreadLanes(marks);
  const [lane, other] = unread;
  if (lane !== undefined) {
    const times = lastCollected(marks, unread);
    const noun = other === undefined ? LANE_NOUN[lane] : null;
    return collected(times.length > 0 ? times : [{ noun, at: UNKNOWN }]);
  }
  const last = lastPublished(marks);
  return collected([{ noun: null, at: last === null ? UNKNOWN : sinceText(last, marks.asOf) }]);
}

/**
 * 늦은 갈래마다 어느 시각까지 반영했는지다. 두 갈래의 시각이 다르면 따로 말한다 — 이른 쪽으로 묶으면 이미 보이는 소식을 반영하지 않았다고 하게 된다.
 */
function lateSentence(late: readonly LateLane[], asOf: string): string {
  const unknown = late.filter(({ through }) => through === null);
  if (unknown.length > 0) return `수집이 늦어 새 ${nounsOf(unknown)}가 아직 반영되지 않았어요`;
  const today = kstDayOf(asOf);
  // `어제 18:30` 옆에 `10:30`만 쓰면 그것도 어제로 들린다. 다른 날이 섞이면 오늘도 적는다.
  const isMixed = late.some(({ through }) => through !== null && kstDayOf(through) !== today);
  const nameOf = ({ through }: LateLane) => {
    if (through === null) return '';
    return isMixed && kstDayOf(through) === today
      ? `오늘 ${timeText(through)}`
      : sinceText(through, asOf);
  };
  // 초만 다른 두 시각은 화면에서 같은 글이다. 글로 견줘 한 번만 쓴다.
  const reach = [...new Set(late.map(nameOf))].map(
    (at) => `${nounsOf(late.filter((lane) => nameOf(lane) === at))}는 ${at}`
  );
  return `수집이 늦어 ${reach.join(', ')}까지만 반영했어요`;
}

function nounsOf(late: readonly LateLane[]): string {
  return late.map(({ lane }) => LANE_NOUN[lane]).join('와 ');
}
