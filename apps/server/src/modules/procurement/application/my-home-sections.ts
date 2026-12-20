/**
 * @module 책임: 홈 줄에서 칸을 만드는 규칙 — 오늘 내 개찰, 이번 달 내 개찰, 다음 개찰, eatbid 값이었다면 낙찰된 공고, 상황(①②③)과 새로 나온
 * 결과 — 을 소유한다(PDR-0035 결정 3·4, ADR 0129 결정 1·2).
 *
 * 줄을 읽는 일과 나눈 까닭: 칸의 규칙(KST 날짜 경계, 상황 우선순위, 줄 상한)은 화면 결정이 바뀔 때 바뀌고, 줄 사실은 장부 규칙이 바뀔 때 바뀐다.
 */
import { Temporal } from "@eatbid/domain";

import { kstDateOf, kstDayStart, type KstDate } from "../domain/kst-day";
import { kstMonthOf, type KstMonth } from "../domain/kst-month";
import { rateDifference, type PercentagePointDifference } from "../domain/percentage-point-difference";
import { earliestFirst, latestFirst, type MyHomeOpenedState, type MyHomeRowRecord } from "./my-home-rows";
import type { ResultSpan } from "./result-period-tally";

/** 이번 달 칸에 싣는 줄 상한이다. 공개 계약 `maxMyHomeMonthRows`와 같다. */
export const MY_HOME_MONTH_ROWS = 1000;
/** 새로 나온 결과·eatbid 값이었다면 낙찰된 공고에 싣는 줄 상한이다. 공개 계약 `maxMyHomeListRows`와 같다. */
export const MY_HOME_LIST_ROWS = 20;

type OpenedRow = MyHomeRowRecord & { readonly state: MyHomeOpenedState };

const isOpened = (row: MyHomeRowRecord): row is OpenedRow => row.state.kind === "opened";

export interface MyHomeTodayRecord {
  readonly total: number;
  readonly resulted: number;
  readonly rosterPending: number;
  readonly beforeOpening: number;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly total: number }[];
  readonly rows: readonly MyHomeRowRecord[];
}

/**
 * 오늘(KST) 개찰한 줄과 개찰할 줄이다. 줄이 없으면 null이다. 사업장마다의 수는 고른 사업장 전부를 0건까지 싣는다 — 머리 숫자에 마우스를 올리면
 * 사업장별 수가 보인다.
 */
export function todayOf(rows: readonly MyHomeRowRecord[], today: KstDate, businessIds: readonly bigint[]): MyHomeTodayRecord | null {
  const todays = rows.filter((row) => kstDateOf(row.openedAt) === today).sort(earliestFirst);
  if (todays.length === 0) return null;
  const opened = todays.filter(isOpened);
  const rosterPending = opened.filter((row) => row.state.result === "roster-pending").length;
  return {
    total: todays.length,
    resulted: opened.length - rosterPending,
    rosterPending,
    beforeOpening: todays.length - opened.length,
    businesses: businessIds.map((registeredBusinessId) => ({
      registeredBusinessId,
      total: todays.filter((row) => row.registeredBusinessId === registeredBusinessId).length,
    })),
    rows: todays.slice(0, MY_HOME_MONTH_ROWS),
  };
}

export interface MyHomeMonthRecord {
  readonly total: number;
  readonly days: readonly { readonly day: KstDate; readonly count: number }[];
  readonly rows: readonly MyHomeRowRecord[];
}

/** 이번 달에 개찰했거나 개찰할 줄이다. 줄이 없으면 null이다. 줄은 늦은 순이라 상한에서 잘리면 오늘에 가깝거나 앞으로 개찰할 줄이 남는다. */
export function monthOf(rows: readonly MyHomeRowRecord[], month: KstMonth): MyHomeMonthRecord | null {
  const inMonth = rows.filter((row) => kstMonthOf(row.openedAt) === month).sort(latestFirst);
  if (inMonth.length === 0) return null;
  const counts = new Map<KstDate, number>();
  for (const row of inMonth) {
    const day = kstDateOf(row.openedAt);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return {
    total: inMonth.length,
    days: [...counts].map(([day, count]) => ({ day, count })).sort((left, right) => left.day.localeCompare(right.day)),
    rows: inMonth.slice(0, MY_HOME_MONTH_ROWS),
  };
}

export interface MyHomeNextOpeningRecord {
  readonly openedAt: Temporal.Instant;
  readonly day: KstDate;
  readonly today: boolean;
  readonly auctionCount: number;
  readonly representative: Pick<MyHomeRowRecord, "auctionAttemptId" | "organizationId" | "organizationLabel">;
}

/**
 * 지금 뒤로 가장 먼저 개찰하는 내 공고 시각과 그 시각의 공고 수다. 사업장 둘이 같은 공고에 넣어도 공고는 한 건이다 — 머리 글이 `○○학교 외 n건`이라
 * 건은 공고다. 대표는 같은 시각 공고 중 id가 가장 작은 것이다(같은 요청이 같은 학교를 낸다).
 */
export function nextOpeningOf(rows: readonly MyHomeRowRecord[], asOf: Temporal.Instant): MyHomeNextOpeningRecord | null {
  const ahead = rows.filter((row) => row.state.kind === "before-opening" && Temporal.Instant.compare(row.openedAt, asOf) > 0).sort(earliestFirst);
  const first = ahead[0];
  if (first === undefined) return null;
  const sameTime = ahead.filter((row) => Temporal.Instant.compare(row.openedAt, first.openedAt) === 0);
  return {
    openedAt: first.openedAt,
    day: kstDateOf(first.openedAt),
    today: kstDateOf(first.openedAt) === kstDateOf(asOf),
    auctionCount: new Set(sameTime.map((row) => row.auctionAttemptId)).size,
    representative: { auctionAttemptId: first.auctionAttemptId, organizationId: first.organizationId, organizationLabel: first.organizationLabel },
  };
}

export interface MyHomeReplayWinsRecord {
  readonly total: number;
  readonly closest: { readonly auctionAttemptId: bigint; readonly registeredBusinessId: bigint; readonly gap: PercentagePointDifference } | null;
  readonly rows: readonly MyHomeRowRecord[];
}

/**
 * 증거 기간 안에서 실제로는 낙찰하지 못했지만 다시 계산한 값이었다면 낙찰했을 줄이다. 결과 기간 집계의 `eatbid 값이었다면 낙찰`(재생 낙찰 수)
 * 중 실제로도 낙찰한 줄을 뺀 것이다.
 *
 * `closest`는 낙찰 값 − 다시 계산한 값(기초금액 대비 %p)이 가장 작은 줄이다. 낙찰 값을 모르는 줄(예정가격 미관측)은 차를 셀 수 없어 고르지 않는다.
 * 차가 같으면 늦게 개찰한 줄이다.
 */
export function replayWinsOf(rows: readonly MyHomeRowRecord[], band: ResultSpan): MyHomeReplayWinsRecord {
  const missed = rows.filter(isOpened).filter((row) => {
    const month = kstMonthOf(row.openedAt);
    const { replay, result } = row.state;
    return month >= band.fromMonth && month <= band.throughMonth && replay.state === "value" && replay.won && result !== "won";
  }).sort(latestFirst);
  let closest: MyHomeReplayWinsRecord["closest"] = null;
  for (const row of missed) {
    const { outcome, replay } = row.state;
    if (outcome.state !== "awarded" || outcome.winning === null || replay.state !== "value") continue;
    const gap = rateDifference(outcome.winning.rate, replay.value.rate);
    if (closest === null || tenThousandths(gap) < tenThousandths(closest.gap)) {
      closest = { auctionAttemptId: row.auctionAttemptId, registeredBusinessId: row.registeredBusinessId, gap };
    }
  }
  return { total: missed.length, closest, rows: missed.slice(0, MY_HOME_LIST_ROWS) };
}

/** %p 차는 소수 넷째까지 정확한 글이다. 부동소수를 거치지 않고 정수로 견준다. */
function tenThousandths(gap: PercentagePointDifference): bigint {
  return BigInt(gap.replace(".", ""));
}

export type MyHomeSituationRecord =
  | {
    readonly kind: "new-results";
    readonly total: number;
    readonly latestPublishedAt: Temporal.Instant;
    readonly rows: readonly MyHomeRowRecord[];
  }
  | { readonly kind: "opening-day" }
  | { readonly kind: "no-opening" };

/**
 * '확인함' 커서가 없는 사람(한 번도 확인하지 않음)의 기준 시각이다 — 오늘(KST) 0시다.
 *
 * 다른 두 길을 버린 까닭:
 * - 모든 결과를 새로 보기: 홈을 처음 여는 사람에게 몇 해치 결과 수천 건이 "방금 나옴"으로 서고, 배포 직후에는 모든 계정이 그렇다. ②는 "몇 등이야?"를
 *   묻는 순간이라 오래된 결과는 그 질문의 답이 아니다.
 * - 새 결과가 없다고 보기: 화면은 ②를 보인 뒤에만 커서를 옮기므로(ADR 0129 결정 2) 커서가 영영 생기지 않고, 그 사람에게는 ②가 끝내 나오지 않는다.
 *
 * 오늘 0시는 홈의 하루 단위(오늘 내 개찰)와 같은 경계다. 오늘 나온 결과는 첫 방문에도 ②로 보이고, 화면이 그 결과를 보인 뒤 커서가 생긴다.
 */
export function firstVisitBaseline(asOf: Temporal.Instant): Temporal.Instant {
  return kstDayStart(kstDateOf(asOf));
}

/**
 * 상황은 서버가 정한다(ADR 0129 결정 2). 우선순위는 ② > ① > ③이다(PDR-0035 결정 4).
 * - ②: 기준 시각보다 늦게 우리 수집이 실은 내 결과가 있다. 명단이 아직 없는 줄(`명단 대기`)은 결과가 아니다.
 * - ①: 아니면 오늘 내 개찰(했거나 할)이 있다.
 * - ③: 둘 다 아니다.
 *
 * `latestPublishedAt`은 보인 새 결과 중 가장 늦은 발행 시각이다 — 줄을 발행 늦은 순으로 자르므로 상한에서 잘려도 그 값은 실린 줄에 있다.
 */
export function situationOf(input: {
  readonly rows: readonly MyHomeRowRecord[];
  readonly seenThrough: Temporal.Instant;
  readonly hasToday: boolean;
}): MyHomeSituationRecord {
  const arrived = input.rows.filter(isOpened).flatMap((row) => {
    const { publishedAt, result } = row.state;
    if (result === "roster-pending" || publishedAt === null || Temporal.Instant.compare(publishedAt, input.seenThrough) <= 0) return [];
    return [{ row, publishedAt }];
  }).sort((left, right) => Temporal.Instant.compare(right.publishedAt, left.publishedAt) || latestFirst(left.row, right.row));
  const latest = arrived[0];
  if (latest !== undefined) {
    return {
      kind: "new-results",
      total: arrived.length,
      latestPublishedAt: latest.publishedAt,
      rows: arrived.slice(0, MY_HOME_LIST_ROWS).map((entry) => entry.row),
    };
  }
  return input.hasToday ? { kind: "opening-day" } : { kind: "no-opening" };
}
