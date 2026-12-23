/**
 * @module 책임: 홈 줄에서 칸을 만드는 규칙 — 개찰 날(오늘 또는 다음 개찰일)의 공고 수·시간대·다음 개찰, 이번 달 내 개찰의 공고 단위 숫자와
 * 날마다 숫자, 새로 나온 결과(공고 수) — 을 소유한다(PDR-0038 결정 1·9, ADR 0129 결정 1·2).
 *
 * 줄을 읽는 일과 나눈 까닭: 칸의 규칙(KST 날짜·시 경계, 공고 단위 셈, 줄 상한)은 화면 결정이 바뀔 때 바뀌고, 줄 사실은 장부 규칙이 바뀔 때 바뀐다.
 */
import { Temporal, type Money } from "@eatbid/domain";

import { kstDateOf, kstDayStart, type KstDate } from "../domain/kst-day";
import { KST_TIME_ZONE, kstMonthOf, type KstMonth } from "../domain/kst-month";
import { earliestFirst, latestFirst, type MyHomeOpenedState, type MyHomeRowRecord } from "./my-home-rows";
import { figuresOfRows, type ResultFigures } from "./result-period-tally";

/** 개찰 날·이번 달 칸에 싣는 줄 상한이다. 공개 계약 `maxMyHomeMonthRows`와 같다. */
export const MY_HOME_MONTH_ROWS = 1000;
/** 새로 나온 결과에 싣는 줄 상한이다. 공개 계약 `maxMyHomeListRows`와 같다. */
export const MY_HOME_LIST_ROWS = 20;

type OpenedRow = MyHomeRowRecord & { readonly state: MyHomeOpenedState };

const isOpened = (row: MyHomeRowRecord): row is OpenedRow => row.state.kind === "opened";

/** 낙찰한 줄의 금액이다. 홈 줄을 결과 기간 집계와 같은 셈(`figuresOfRows`)에 넣을 때 쓴다. */
function wonAmountOf(row: OpenedRow): Money | null {
  const { own } = row.state;
  return own !== null && own.won && own.value !== null ? own.value.amount : null;
}

/** 개찰한 줄을 공고 단위 숫자로 센다 — 결과 기간 집계와 같은 셈이라 같은 달이면 결과 화면과 같은 숫자다. */
function figuresOfHomeRows(rows: readonly MyHomeRowRecord[]): ResultFigures {
  return figuresOfRows(rows.filter(isOpened).map((row) => ({
    auctionAttemptId: row.auctionAttemptId,
    registeredBusinessId: row.registeredBusinessId,
    result: row.state.result,
    replay: row.state.replay,
    wonAmount: wonAmountOf(row),
  })));
}

/** 개찰 시각의 KST 시(0~23)다. 시간대 묶음은 시로 내린다(PDR-0038 결정 7). */
function kstHourOf(instant: Temporal.Instant): number {
  return instant.toZonedDateTimeISO(KST_TIME_ZONE).hour;
}

type AuctionStatus = "resulted" | "roster-pending" | "before-opening";

/**
 * 공고 하나의 상태다. 줄이 여럿이면(사업장 여럿) 개찰한 줄을 앞세운다 — 한 사업장의 확장 관측이 아직 개찰 전으로 보여도 명단 줄이 있으면 개찰한
 * 공고다. 개찰한 줄 가운데 하나라도 결과가 나왔으면 결과가 나온 공고다.
 */
function auctionStatusOf(rows: readonly MyHomeRowRecord[]): AuctionStatus {
  const opened = rows.filter(isOpened);
  if (opened.length === 0) return "before-opening";
  return opened.some((row) => row.state.result !== "roster-pending") ? "resulted" : "roster-pending";
}

function byAuction(rows: readonly MyHomeRowRecord[]): Map<bigint, MyHomeRowRecord[]> {
  const grouped = new Map<bigint, MyHomeRowRecord[]>();
  for (const row of rows) grouped.set(row.auctionAttemptId, [...grouped.get(row.auctionAttemptId) ?? [], row]);
  return grouped;
}

const statusCounts = (): Record<AuctionStatus, number> => ({ resulted: 0, "roster-pending": 0, "before-opening": 0 });

function countsRecord(counts: Record<AuctionStatus, number>): Omit<MyHomeHourRecord, "hour"> {
  return {
    auctionCount: counts.resulted + counts["roster-pending"] + counts["before-opening"],
    resulted: counts.resulted,
    rosterPending: counts["roster-pending"],
    beforeOpening: counts["before-opening"],
  };
}

export interface MyHomeNextRecord {
  readonly openedAt: Temporal.Instant;
  readonly day: KstDate;
  readonly auctionCount: number;
}

export interface MyHomeHourRecord {
  readonly hour: number;
  readonly auctionCount: number;
  readonly resulted: number;
  readonly rosterPending: number;
  readonly beforeOpening: number;
}

export interface MyHomeOpeningDayRecord {
  readonly day: KstDate;
  readonly today: boolean;
  readonly auctionCount: number;
  readonly resulted: number;
  readonly rosterPending: number;
  readonly beforeOpening: number;
  /** 시마다 `resulted` + `rosterPending` + `beforeOpening` = `auctionCount`다(시계 구슬의 세 모양). */
  readonly hours: readonly MyHomeHourRecord[];
  readonly next: MyHomeNextRecord | null;
  readonly rows: readonly MyHomeRowRecord[];
}

/**
 * 지금 뒤로 가장 먼저 개찰하는 내 공고 시각과 그 시각의 공고 수다. 사업장 둘이 같은 공고에 넣어도 공고는 한 건이다. 개찰 전 줄만 본다 — 개찰
 * 시각이 지났는데 명단이 없는 줄은 `명단 대기`이지 다음 개찰이 아니다.
 */
function nextOf(rows: readonly MyHomeRowRecord[], asOf: Temporal.Instant): MyHomeNextRecord | null {
  const ahead = rows.filter((row) => row.state.kind === "before-opening" && Temporal.Instant.compare(row.openedAt, asOf) > 0).sort(earliestFirst);
  const first = ahead[0];
  if (first === undefined) return null;
  const sameTime = ahead.filter((row) => Temporal.Instant.compare(row.openedAt, first.openedAt) === 0);
  return { openedAt: first.openedAt, day: kstDateOf(first.openedAt), auctionCount: new Set(sameTime.map((row) => row.auctionAttemptId)).size };
}

/**
 * 개찰 날이다 — 오늘(KST) 내 개찰이 있으면 자정까지 오늘이고, 없으면 다음 개찰일이다(개찰 없는 날의 `내일 9시`). 둘 다 없으면 null이다.
 * `next`는 개찰 날과 따로 센다 — 오늘 마지막 개찰이 지나도 개찰 날은 오늘에 머물고 `next`가 31일 안의 다음 개찰(다른 날)을 싣는다.
 *
 * 숫자는 공고 단위다(PDR-0038 결정 9). 줄은 사업장마다 한 줄이라 공고 수보다 많을 수 있다.
 */
export function openingDayOf(rows: readonly MyHomeRowRecord[], asOf: Temporal.Instant): MyHomeOpeningDayRecord | null {
  const today = kstDateOf(asOf);
  const next = nextOf(rows, asOf);
  const hasToday = rows.some((row) => kstDateOf(row.openedAt) === today);
  const day = hasToday ? today : next?.day;
  if (day === undefined) return null;
  const dayRows = rows.filter((row) => kstDateOf(row.openedAt) === day).sort(earliestFirst);
  const counts = statusCounts();
  const hours = new Map<number, Record<AuctionStatus, number>>();
  for (const auctionRows of byAuction(dayRows).values()) {
    const status = auctionStatusOf(auctionRows);
    counts[status] += 1;
    const first = auctionRows[0];
    if (first === undefined) continue;
    const hour = kstHourOf(first.openedAt);
    const bucket = hours.get(hour) ?? statusCounts();
    bucket[status] += 1;
    hours.set(hour, bucket);
  }
  return {
    day,
    today: day === today,
    ...countsRecord(counts),
    hours: [...hours].sort(([left], [right]) => left - right).map(([hour, bucket]) => ({ hour, ...countsRecord(bucket) })),
    next,
    rows: dayRows.slice(0, MY_HOME_MONTH_ROWS),
  };
}

export interface MyHomeMonthRecord {
  readonly figures: ResultFigures;
  readonly days: readonly { readonly day: KstDate; readonly figures: ResultFigures }[];
  readonly total: number;
  readonly rows: readonly MyHomeRowRecord[];
}

/**
 * 이번 달에 개찰했거나 개찰할 줄이다. 줄이 없으면 null이다. 숫자는 개찰한 줄의 공고 단위 숫자이고 날마다의 숫자는 개찰한 날만 싣는다. 줄은
 * 늦은 순이라 상한에서 잘리면 오늘에 가깝거나 앞으로 개찰할 줄이 남는다.
 */
export function monthOf(rows: readonly MyHomeRowRecord[], month: KstMonth): MyHomeMonthRecord | null {
  const inMonth = rows.filter((row) => kstMonthOf(row.openedAt) === month).sort(latestFirst);
  if (inMonth.length === 0) return null;
  const byDay = new Map<KstDate, MyHomeRowRecord[]>();
  for (const row of inMonth.filter(isOpened)) {
    const day = kstDateOf(row.openedAt);
    byDay.set(day, [...byDay.get(day) ?? [], row]);
  }
  return {
    figures: figuresOfHomeRows(inMonth),
    days: [...byDay].sort(([left], [right]) => left.localeCompare(right)).map(([day, dayRows]) => ({ day, figures: figuresOfHomeRows(dayRows) })),
    total: inMonth.length,
    rows: inMonth.slice(0, MY_HOME_MONTH_ROWS),
  };
}

export type MyHomeSituationRecord =
  | {
    readonly kind: "new-results";
    readonly total: number;
    /** 이 시각 뒤에 실린 결과를 새 결과로 셌다 — '확인함' 커서이고, 없으면 첫 방문 기준 시각이다. */
    readonly seenThrough: Temporal.Instant;
    readonly latestPublishedAt: Temporal.Instant;
    readonly rows: readonly MyHomeRowRecord[];
  }
  | { readonly kind: "opening-day" }
  | { readonly kind: "no-opening" };

/**
 * '확인함' 커서가 없는 사람(한 번도 확인하지 않음)의 기준 시각이다 — 오늘(KST) 0시다.
 *
 * 다른 두 길을 버린 까닭:
 * - 모든 결과를 새로 보기: 홈을 처음 여는 사람에게 몇 해치 결과 수천 건이 "새 결과"로 서고, 배포 직후에는 모든 계정이 그렇다. 새 결과는
 *   "몇 등이야?"를 묻는 순간이라 오래된 결과는 그 질문의 답이 아니다.
 * - 새 결과가 없다고 보기: 화면은 새 결과를 펼친 뒤에만 커서를 옮기므로(ADR 0129 결정 2) 커서가 영영 생기지 않고, 그 사람에게는 새 결과가 끝내
 *   나오지 않는다.
 *
 * 오늘 0시는 홈의 하루 단위(개찰 날)와 같은 경계다. 오늘 나온 결과는 첫 방문에도 새 결과로 보이고, 화면이 그 칸을 펼친 뒤 커서가 생긴다.
 */
export function firstVisitBaseline(asOf: Temporal.Instant): Temporal.Instant {
  return kstDayStart(kstDateOf(asOf));
}

/**
 * 새 결과는 서버가 정한다(ADR 0129 결정 2). 기준 시각보다 늦게 우리 수집이 실은 내 결과가 있으면 `new-results`이고 `total`은 공고 수다
 * (PDR-0038 결정 9). 명단이 아직 없는 줄(`명단 대기`)은 결과가 아니다. 없으면 오늘 내 개찰이 있는지로 둘을 나눈다.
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
      total: new Set(arrived.map((entry) => entry.row.auctionAttemptId)).size,
      seenThrough: input.seenThrough,
      latestPublishedAt: latest.publishedAt,
      rows: arrived.slice(0, MY_HOME_LIST_ROWS).map((entry) => entry.row),
    };
  }
  return input.hasToday ? { kind: "opening-day" } : { kind: "no-opening" };
}
