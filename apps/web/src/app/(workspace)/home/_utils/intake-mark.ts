/**
 * @module 책임: 수집 표지로 홈이 고를 두 가지 — 수집이 늦었는지와 어디까지 반영됐는지, 칸이 읽은 응답이 지금 화면의 build보다 뒤처졌는지 — 를 정한다. 늦음
 * 판정은 서버가 하고 여기서는 글로만 옮긴다(ADR 0121 결정 5).
 */
import type { IntakeStatusV1Response } from '@/api/intake';
import type { IntakeNoun } from '@/capabilities/live-intake';
import { compareInstants } from '@/shared/lib/instant-clock';

import { kstDayOf, sinceText } from './national-days';

/** 새 공고 갈래와 개찰 결과 갈래다. 개찰 수도 결과와 같은 build를 읽는다. 한 문장에 함께 부를 때도 이 차례다. */
const LANES = ['notices', 'results'] as const;
export type IntakeLane = (typeof LANES)[number];

/** 갈래를 화면이 부르는 이름이다. */
export const LANE_NOUN = { notices: '공고', results: '결과' } as const satisfies Record<
  IntakeLane,
  IntakeNoun
>;

/** 늦은 갈래와, 그 갈래들이 모두 반영된 시각이다. */
export interface LateIntake {
  readonly lanes: readonly IntakeLane[];
  /** `08:30`, `어제 18:30`이다. 두 갈래가 다 늦으면 더 이른 시각까지만 온전히 반영된 것이다. 반영한 회차 기록이 없으면 null이다. */
  readonly through: string | null;
}

/** 늦지 않았거나 표지를 못 읽었으면 null이다 — 모르는 늦음을 지어내지 않는다. */
export function lateIntake(marks: IntakeStatusV1Response | null): LateIntake | null {
  if (marks === null) return null;
  const lanes = LANES.filter((lane) => marks[lane].state === 'late');
  if (lanes.length === 0) return null;
  const { noticesThrough = null, resultsThrough = null } = marks.visible;
  const reached = { notices: noticesThrough, results: resultsThrough };
  const instants = lanes.map((lane) => reached[lane]).filter((through) => through !== null);
  const earliest =
    instants.length < lanes.length ? null : (instants.toSorted(compareInstants)[0] ?? null);
  return { lanes, through: earliest === null ? null : sinceText(earliest, marks.asOf) };
}

/** 머리 줄의 늦음 표지다. 한 갈래만 늦으면 어느 쪽인지 함께 말한다. 반영한 시각을 모르면 `reach`가 null이라 표지만 남는다. */
export function lateReach(
  marks: IntakeStatusV1Response | null
): { readonly reach: string | null } | null {
  const late = lateIntake(marks);
  if (late === null) return null;
  if (late.through === null) return { reach: null };
  const [only, other] = late.lanes;
  const which = only !== undefined && other === undefined ? `${LANE_NOUN[only]} ` : '';
  return { reach: `${which}${late.through}까지 반영했어요` };
}

/** 응답이 읽은 시각과, 갈래마다 어느 build에서 나왔는지다. 그 응답이 읽는 갈래만 적는다. */
export interface BuiltRead {
  readonly asOf: string;
  readonly builds: Readonly<Partial<Record<IntakeLane, string | null>>>;
}

/** 응답을 다시 읽을 때인가다. 읽은 갈래의 build가 바뀌었거나, 어제 읽은 응답으로 오늘을 말하고 있으면 그렇다. */
export function isBehind(
  { asOf, builds }: BuiltRead,
  marks: IntakeStatusV1Response | null
): boolean {
  if (marks === null) return false;
  const visible = {
    notices: marks.visible.openAuctionBuildId,
    results: marks.visible.roundSummaryBuildId
  };
  // 활성 build를 모르는 갈래는 견줄 수 없다.
  const known = LANES.filter((lane) => builds[lane] !== undefined && visible[lane] !== null);
  if (known.length === 0) return false;
  return (
    known.some((lane) => builds[lane] !== visible[lane]) || kstDayOf(asOf) !== kstDayOf(marks.asOf)
  );
}
