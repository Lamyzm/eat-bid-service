/**
 * @module 책임: 수집 표지로 전국 칸이 고를 두 가지 — 수집이 늦었는지와 어디까지 반영됐는지, 칸이 읽은 응답이 지금 화면의 build보다 뒤처졌는지 — 를 정한다.
 * 늦음 판정은 서버가 하고 여기서는 글로만 옮긴다(ADR 0121 결정 5).
 */
import type { IntakeStatusV1Response } from '@/api/intake';
import type { IntakeNoun } from '@/capabilities/live-intake';
import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { kstDayOf, sinceText } from './national-days';

/** 새 공고 갈래와 개찰 결과 갈래다. 개찰 수도 결과와 같은 build를 읽는다. */
export type IntakeLane = 'notices' | 'results';

/** 갈래를 화면이 부르는 이름이다. */
export const LANE_NOUN = { notices: '공고', results: '결과' } as const satisfies Record<
  IntakeLane,
  IntakeNoun
>;

/** 늦은 갈래가 마지막으로 반영한 시각이다. 늦지 않았거나 표지를 못 읽었으면 null이다 — 모르는 늦음을 지어내지 않는다. */
export interface LateIntake {
  /** `08:30`, `어제 18:30`이다. 반영한 회차 기록이 없으면 null이다. */
  readonly through: string | null;
}

export function lateIntake(
  marks: IntakeStatusV1Response | null,
  lane: IntakeLane
): LateIntake | null {
  if (marks === null || marks[lane].state !== 'late') return null;
  const { noticesThrough, resultsThrough } = marks.visible;
  const through = (lane === 'notices' ? noticesThrough : resultsThrough) ?? null;
  return { through: through === null ? null : sinceText(through, marks.asOf) };
}

/** 마지막으로 수집을 마친 시각 `11:21`이다. 경과(`3분 전`)와 달리 분마다 글이 바뀌지 않는다. 표지를 못 읽었거나 기록이 없으면 null이다. */
export function collectedAt(marks: IntakeStatusV1Response | null, lane: IntakeLane): string | null {
  const last = marks?.[lane].lastPublishedAt ?? null;
  return marks === null || last === null ? null : sinceText(last, marks.asOf);
}

/**
 * 머리 줄의 늦음 표지다. 두 갈래가 다 늦으면 더 이른 시각까지만 온전히 반영된 것이고, 한 갈래만 늦으면 어느 쪽인지 함께 말한다. 반영한 회차 기록이
 * 없으면 `reach`가 null이라 표지만 남는다.
 */
export function lateReach(
  marks: IntakeStatusV1Response | null
): { readonly reach: string | null } | null {
  if (marks === null) return null;
  const { noticesThrough = null, resultsThrough = null } = marks.visible;
  const lanes = [
    { lane: 'results', through: resultsThrough },
    { lane: 'notices', through: noticesThrough }
  ] as const;
  const late = lanes.filter(({ lane }) => marks[lane].state === 'late');
  const [first, second] = late;
  if (first === undefined) return null;
  const instants = late.flatMap(({ through }) => (through === null ? [] : [through]));
  if (instants.length < late.length) return { reach: null };
  const earliest = instants.reduce((left, right) =>
    instantMilliseconds(left) <= instantMilliseconds(right) ? left : right
  );
  const which = second === undefined ? `${LANE_NOUN[first.lane]} ` : '';
  return { reach: `${which}${sinceText(earliest, marks.asOf)}까지 반영했어요` };
}

/** `수집이 늦어 08:30 뒤 결과는 아직 없어요`. */
export function lateSentence({ through }: LateIntake, lane: IntakeLane): string {
  return through === null
    ? `수집이 늦어 새 ${LANE_NOUN[lane]}가 아직 반영되지 않았어요`
    : `수집이 늦어 ${through} 뒤 ${LANE_NOUN[lane]}는 아직 없어요`;
}

/** 응답이 자기를 만든 build와 읽은 시각을 말하는 칸이다. */
export interface BuiltRead {
  readonly meta: {
    readonly asOf: string;
    readonly lineage: { readonly buildId: string | null };
  };
}

/** 응답을 다시 읽을 때인가다. 화면의 build가 바뀌었거나, 어제 읽은 응답으로 오늘을 말하고 있으면 그렇다. */
export function isBehind(
  { meta }: BuiltRead,
  marks: IntakeStatusV1Response | null,
  lane: IntakeLane
): boolean {
  if (marks === null) return false;
  const { openAuctionBuildId, roundSummaryBuildId } = marks.visible;
  const buildId = lane === 'notices' ? openAuctionBuildId : roundSummaryBuildId;
  if (buildId === null) return false;
  return meta.lineage.buildId !== buildId || kstDayOf(meta.asOf) !== kstDayOf(marks.asOf);
}
