/**
 * @module 책임: 수집 표지로 홈이 고를 세 가지 — 수집이 늦었는지와 어디까지 반영됐는지, 0건이라고 말해도 되는 수인지, 칸이 읽은 응답이 표지보다 뒤처졌는지 — 를
 * 정한다. `수집 늦음` 표지는 서버의 판정을 글로만 옮긴다(ADR 0121 결정 5).
 */
import type { IntakeStatusV1Response } from '@/api/intake';
import type { IntakeNoun } from '@/capabilities/live-intake';
import { compareInstants, instantMilliseconds } from '@/shared/lib/instant-clock';

import { kstDayOf, sinceText } from './national-days';

/** 새 공고 갈래와 개찰 결과 갈래다. 개찰 수도 결과와 같은 build를 읽는다. 한 문장에 함께 부를 때도 이 차례다. */
const LANES = ['notices', 'results'] as const;
export type IntakeLane = (typeof LANES)[number];

/** 갈래를 화면이 부르는 이름이다. */
export const LANE_NOUN = { notices: '공고', results: '결과' } as const satisfies Record<
  IntakeLane,
  IntakeNoun
>;

/** 수집이 늦은 갈래 하나다. */
export interface LateLane {
  readonly lane: IntakeLane;
  /** 이 갈래를 반영한 시각이다. 반영한 회차 기록이 없으면 null이다. */
  readonly through: string | null;
}

/** 갈래마다 반영한 마지막 수집의 시각이다. 서버가 싣지 않았으면 undefined다. */
function reachedOf({ visible }: IntakeStatusV1Response) {
  return { notices: visible.noticesThrough, results: visible.resultsThrough };
}

/** 서버가 늦다고 한 갈래들이다. 늦지 않았거나 표지를 못 읽었으면 비어 있다 — 모르는 늦음을 지어내지 않는다. */
export function lateLanes(marks: IntakeStatusV1Response | null): readonly LateLane[] {
  if (marks === null) return [];
  const reached = reachedOf(marks);
  return LANES.filter((lane) => marks[lane].state === 'late').map((lane) => ({
    lane,
    through: reached[lane] ?? null
  }));
}

/**
 * 반영한 지 이만큼이 넘었으면 그 사이의 소식을 읽지 못한 것으로 본다. 정상일 때의 가장 긴 간격보다 길어야 멀쩡한 `0건`을 `–`로 바꾸지 않는다. 성수기에는 회차 하나가
 * 66분까지 걸렸다(#907).
 */
const UNREAD_AFTER_MS = 90 * 60_000;

/**
 * 건수가 0이어도 0건이라고 말할 수 없는 갈래들이다. 서버의 `late`만으로는 모자란다. 밤 21시부터 아침 7시까지는 멈춰 있어도 `late`가 아니고, 다시 시작한
 * 직후에는 밀린 소식을 읽기 전인데도 `collecting`이다. 그래서 반영한 시각도 함께 본다(#1332). 날짜로 견주지 않는 까닭은 정상인 날에도 자정이 지나면 첫 반영까지
 * 모르는 수가 되기 때문이다.
 */
export function unreadLanes(marks: IntakeStatusV1Response | null): readonly IntakeLane[] {
  if (marks === null) return [];
  const reached = reachedOf(marks);
  const oldest = instantMilliseconds(marks.asOf) - UNREAD_AFTER_MS;
  const isUnreached = (through: string | null | undefined) =>
    through === null || (through !== undefined && instantMilliseconds(through) < oldest);
  return LANES.filter((lane) => marks[lane].state === 'late' || isUnreached(reached[lane]));
}

/** 0건이라고 말할 수 없는 수인가다. `late`는 `unreadLanes`가 준 갈래다. 그 갈래의 0건은 없다는 뜻이 아니라 아직 읽지 못했다는 뜻이다. `all`은 두 갈래를 더한 수다. */
export function isUnread(
  count: number,
  lane: IntakeLane | 'all',
  late: readonly IntakeLane[]
): boolean {
  return count === 0 && (lane === 'all' ? late.length > 0 : late.includes(lane));
}

/** 결과를 하나도 읽지 못한 칸의 글이다. 결과가 없다거나 안 나왔다고 하지 않는다. 전국 현황판의 빈 결과 목록과 같은 문장이다. */
export const UNREAD_RESULTS_TEXT = '들어온 결과가 아직 없어요';

/**
 * 머리 줄의 늦음 표지다. 한 갈래만 늦으면 어느 쪽인지 함께 말한다. 두 갈래가 다 늦으면 둘 다 반영한 더 이른 시각을 쓴다 — 자리가 좁아 시각을 하나만 쓰고, 갈래마다의
 * 시각은 전국 현황판이 말한다. 반영한 시각을 모르면 `reach`가 null이라 표지만 남는다.
 */
export function lateReach(
  marks: IntakeStatusV1Response | null
): { readonly reach: string | null } | null {
  const late = lateLanes(marks);
  const [only, other] = late;
  if (marks === null || only === undefined) return null;
  const reached = late.map(({ through }) => through).filter((through) => through !== null);
  const [earliest] = reached.toSorted(compareInstants);
  if (earliest === undefined || reached.length < late.length) return { reach: null };
  const which = other === undefined ? `${LANE_NOUN[only.lane]} ` : '';
  return { reach: `${which}${sinceText(earliest, marks.asOf)}까지 반영했어요` };
}

/** 응답이 읽은 시각과, 갈래마다 어느 build에서 나왔는지다. 그 응답이 읽는 갈래만 적는다. */
export interface BuiltRead {
  readonly asOf: string;
  readonly builds: Readonly<Partial<Record<IntakeLane, string | null>>>;
  /**
   * 결과를 읽은 응답이 담은 마지막 결과 수집의 시각이다. build를 만든 뒤에 수집한 결과도 응답에 바로 들어오므로(ADR 0139) 번호가 같아도 이 시각이 다르면 건수가 다르다.
   * 결과를 읽지 않거나 시각을 모르면 없다.
   */
  readonly resultsThrough?: string | null | undefined;
}

type ResultsThrough = BuiltRead['resultsThrough'];

/** 담은 결과 수집의 앞뒤다. 한쪽이라도 시각을 모르면 0이라 어긋났다고 하지 않는다. */
export function compareResultsThrough(one: ResultsThrough, other: ResultsThrough): number {
  return one && other ? compareInstants(one, other) : 0;
}

/**
 * 두 응답이 함께 읽은 갈래 가운데 서로 다른 때 읽은 것을 `갈래 build build`로 적는다. 결과는 담은 수집의 시각이 달라도 적는다. 모두 같으면 null이다. 한쪽이 읽지
 * 않았거나 모르는 값은 견주지 않는다.
 */
export function buildsApart(one: BuiltRead, other: BuiltRead): string | null {
  const apart = LANES.flatMap((lane) => {
    const [left, right] = [one.builds[lane], other.builds[lane]];
    return left && right && left !== right ? [`${lane} ${left} ${right}`] : [];
  });
  if (compareResultsThrough(one.resultsThrough, other.resultsThrough) !== 0)
    apart.push(`through ${one.resultsThrough} ${other.resultsThrough}`);
  return apart.length === 0 ? null : apart.join(', ');
}

/** 응답이 읽은 갈래의 build가 표지와 같은가다. 활성 build를 모르는 갈래는 견줄 수 없고, 견줄 갈래가 하나도 없으면 `unknown`이다. */
function buildAgainst(
  { builds }: BuiltRead,
  { visible: { openAuctionBuildId, roundSummaryBuildId } }: IntakeStatusV1Response
): 'same' | 'other' | 'unknown' {
  const visible = { notices: openAuctionBuildId, results: roundSummaryBuildId };
  const known = LANES.filter((lane) => builds[lane] !== undefined && visible[lane] !== null);
  if (known.length === 0) return 'unknown';
  return known.some((lane) => builds[lane] !== visible[lane]) ? 'other' : 'same';
}

/**
 * 응답을 다시 읽을 때인가다. 읽은 갈래의 build가 바뀌었거나, 표지가 더 나중의 결과 수집을 담았거나, 어제 읽은 응답으로 오늘을 말하고 있으면 그렇다. 재처리한 결과는
 * build로만 들어오므로 build와 시각을 둘 다 본다. 표지보다 나중에 나온 응답은 낡은 것이 아니다. 그때는 표지가 낡았다(`isAhead`).
 */
export function isBehind(read: BuiltRead, marks: IntakeStatusV1Response | null): boolean {
  if (marks === null || compareInstants(read.asOf, marks.asOf) > 0) return false;
  if (compareResultsThrough(read.resultsThrough, marks.visible.resultsThrough) < 0) return true;
  switch (buildAgainst(read, marks)) {
    case 'unknown':
      return false;
    case 'other':
      return true;
    case 'same':
      return kstDayOf(read.asOf) !== kstDayOf(marks.asOf);
  }
}

/** 표지보다 나중에 나왔고, build가 다르거나 더 나중의 결과 수집을 담은 응답인가다. 그때는 표지가 낡았다. */
export function isAhead(read: BuiltRead, marks: IntakeStatusV1Response | null): boolean {
  if (marks === null || compareInstants(read.asOf, marks.asOf) <= 0) return false;
  return (
    buildAgainst(read, marks) === 'other' ||
    compareResultsThrough(read.resultsThrough, marks.visible.resultsThrough) > 0
  );
}
