/**
 * @module 책임: 수집 관제 보드와 모드 상세가 같은 말로 쓰는 경과·주기·회차 결과·판정 창·걸린 시간의 화면 글을 소유한다(#576).
 *
 * 경과는 응답의 `observedAt`에서 센다. 브라우저 시계를 읽지 않는다 — 서버가 판정 근거를 읽은 시각과 같은 기준이어야 한다.
 * 경과를 기준 값과 견주지 않는다. 색·굵기를 바꾸는 판정은 감시 평가기의 위반 몫이다(ADR 0092 결정 5).
 */
import { Temporal } from '@eatbid/domain';

import type {
  CollectionBoardV1Response,
  CollectionExpectation,
  CollectionTick,
  CollectionUnfinishedTick
} from '@/api/operator';
import { groupDigits } from '@/shared/lib/number-format';
import type { Tone } from '@/shared/ui/tone-tag';

const SEOUL = 'Asia/Seoul';
/** 기준 값이 이만큼(분) 이상이면 경과와 기준을 함께 시간으로 쓴다. */
const HOUR_BASIS_FROM = 120;

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** 내림한 경과 분. 반올림하면 44.6분이 기준 45분과 같아 보인다. */
export function elapsedMinutes(from: string, observedAt: string): number {
  const span = Temporal.Instant.from(observedAt).since(Temporal.Instant.from(from));
  return Math.max(0, Math.floor(span.total({ unit: 'minutes' })));
}

/** `방금`·`12분 전`·`8시간 전`·`3일 전`. */
export function agoText(instant: string, observedAt: string): string {
  const minutes = elapsedMinutes(instant, observedAt);
  if (minutes < 1) return '방금';
  if (minutes < 120) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

/** 기준 값 `45분`·`50시간`. 120분 이상이면 시간이다. 없으면 `없음`. */
export function basisText(basisMinutes: number | null): string {
  if (basisMinutes === null) return '없음';
  return basisMinutes >= HOUR_BASIS_FROM
    ? `${groupDigits(Math.floor(basisMinutes / 60))}시간`
    : `${basisMinutes}분`;
}

/**
 * 기준 값과 나란히 쓰는 경과와 기준이다. 운영자가 눈으로 견주므로 둘은 늘 같은 단위다 — 기준이 120분 이상이면 둘 다 시간,
 * 아니면 둘 다 분(`300분 전`)이다. 평가기가 신선도를 보지 않는 모드는 `감시 안 함`이다.
 */
export function elapsedAgainstBasis(
  instant: string | null,
  basisMinutes: number | null,
  observedAt: string
): { readonly elapsed: string; readonly basis: string } {
  return {
    elapsed: elapsedText(instant, basisMinutes, observedAt),
    basis: basisMinutes === null ? '감시 안 함' : `기준 ${basisText(basisMinutes)}`
  };
}

function elapsedText(
  instant: string | null,
  basisMinutes: number | null,
  observedAt: string
): string {
  if (instant === null) return '없음';
  if (basisMinutes === null) return agoText(instant, observedAt);
  const minutes = elapsedMinutes(instant, observedAt);
  if (basisMinutes >= HOUR_BASIS_FROM) return `${groupDigits(Math.floor(minutes / 60))}시간 전`;
  return minutesAgoText(minutes);
}

function minutesAgoText(minutes: number): string {
  return minutes < 1 ? '방금' : `${groupDigits(minutes)}분 전`;
}

/** `10분마다`·`1시간마다`·`24시간마다`. 시간으로 나누어떨어지지 않으면 분이다. */
export function intervalText(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}시간마다`;
  return `${minutes}분마다`;
}

const UNFINISHED_TEXT: Readonly<Record<CollectionUnfinishedTick['runStatus'], string>> = {
  running: '수집 중',
  planned: '시작 전',
  validated: '발행 대기'
};

/** 회차 결과 칩의 글이다. 칩은 모두 중립 톤이다 — 실패도 판정이 아니라 사실이고, 판정의 색은 위반에서만 온다. */
export function tickResultText(tick: CollectionTick): string {
  switch (tick.outcome) {
    case 'published':
      return tick.productive ? '발행' : '0건 발행';
    case 'failed':
      return '실패';
    case 'unfinished':
      return UNFINISHED_TEXT[tick.runStatus];
  }
}

export function unfinishedStatusText(runStatus: CollectionUnfinishedTick['runStatus']): string {
  return UNFINISHED_TEXT[runStatus];
}

/**
 * 마지막 생산 뒤 0건 발행으로 끝난 실행 수다. 서버의 같은 칸은 평가기처럼 run 행을 세므로, 실행 하나가 run 둘을 남기는 모드에서는
 * 둘이 갈린다 — 상세가 둘을 나란히 보여 운영자가 이력 표와 맞춰 보게 한다. 이력 창이 마지막 생산까지 닿지 않으면 셀 수 없어 null이다.
 */
export function emptyTicksSinceProductive(
  ticks: readonly CollectionTick[],
  lastProductiveAt: string | null
): number | null {
  if (lastProductiveAt === null) return null;
  const since = Temporal.Instant.from(lastProductiveAt);
  // 이력 순서를 가정하지 않고 가장 이른 시작을 찾는다.
  const earliest = ticks.reduce<Temporal.Instant | null>((min, tick) => {
    const start = Temporal.Instant.from(tick.startedAt);
    return min === null || Temporal.Instant.compare(start, min) < 0 ? start : min;
  }, null);
  if (earliest === null || Temporal.Instant.compare(earliest, since) > 0) return null;
  return ticks.filter(
    (tick) =>
      tick.outcome === 'published' &&
      !tick.productive &&
      Temporal.Instant.compare(Temporal.Instant.from(tick.startedAt), since) > 0
  ).length;
}

/** 판정 창 칩. 신선도로 판정하지 않는 모드(null)는 칩이 없다. */
export function judgeWindowChip(
  inJudgeWindow: boolean | null
): { readonly text: string; readonly tone: Tone } | null {
  if (inJudgeWindow === null) return null;
  return { text: inJudgeWindow ? '감시 시간 안' : '감시 시간 밖', tone: 'neutral' };
}

/** 상세의 `지금` 칸. 신선도로 판정하지 않는 모드는 `판정 안 함`이다. */
export function judgeNowText(inJudgeWindow: boolean | null): string {
  return judgeWindowChip(inJudgeWindow)?.text ?? '감시 안 함';
}

/** `평일 09:00~16:59`. 평가기 SQL이 시각 양끝을 포함하므로 끝 시각은 `:59`다. */
export function judgeWindowText(expectation: CollectionExpectation): string {
  const days = expectation.judgeWeekdaysOnly ? '평일' : '매일';
  if (expectation.judgeStartHour === null || expectation.judgeEndHour === null)
    return `${days} 종일`;
  return `${days} ${twoDigits(expectation.judgeStartHour)}:00~${twoDigits(expectation.judgeEndHour)}:59`;
}

function seoul(instant: string): Temporal.ZonedDateTime {
  return Temporal.Instant.from(instant).toZonedDateTimeISO(SEOUL);
}

/** 머리의 `14:32:05`. */
export function clockText(instant: string): string {
  const zoned = seoul(instant);
  return `${twoDigits(zoned.hour)}:${twoDigits(zoned.minute)}:${twoDigits(zoned.second)}`;
}

/** 이력·위반의 `12-10 14:30` 또는 초까지 `12-10 14:30:02`. */
export function momentText(instant: string, withSeconds = false): string {
  const zoned = seoul(instant);
  const minute = `${twoDigits(zoned.month)}-${twoDigits(zoned.day)} ${twoDigits(zoned.hour)}:${twoDigits(zoned.minute)}`;
  return withSeconds ? `${minute}:${twoDigits(zoned.second)}` : minute;
}

const WEEKDAY = ['월', '화', '수', '목', '금', '토', '일'] as const;

/** 이력 표 날짜 묶음 머리 `12월 9일 (수)`와 그 날짜 열쇠. */
export function seoulDay(instant: string): { readonly key: string; readonly text: string } {
  const date = seoul(instant).toPlainDate();
  return {
    key: date.toString(),
    text: `${date.month}월 ${date.day}일 (${WEEKDAY[date.dayOfWeek - 1]})`
  };
}

/** 걸린 시간 `48초`·`2분 13초`·`1시간 4분`. */
export function durationText(startedAt: string, endedAt: string): string {
  const seconds = Math.max(
    0,
    Math.floor(
      Temporal.Instant.from(endedAt)
        .since(Temporal.Instant.from(startedAt))
        .total({ unit: 'seconds' })
    )
  );
  if (seconds < 60) return `${seconds}초`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}분 ${seconds % 60}초`;
  return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
}

/** 직전 발행 표본의 계약 최대(14)면 수를 적지 않는다. 그보다 적을 때만 몇 회의 중앙값인지 적는다. */
const FULL_MEDIAN_SAMPLE = 14;

/** 모드 줄 `마지막 발행 건수` 아래의 `직전 5회 중앙값 7.5건`·`직전 중앙값 12건`·`직전 발행 없음`. */
export function previousMedianText(median: string | null, sampleSize: number): string {
  if (median === null) return '직전 발행 없음';
  if (sampleSize < FULL_MEDIAN_SAMPLE) return `직전 ${sampleSize}회 중앙값 ${medianText(median)}`;
  return `직전 중앙값 ${medianText(median)}`;
}

/**
 * 보드 `열린 경보` 머리 옆 글이다. 목록이 잘렸으면 몇 건 중 몇 건인지, 아니면 마지막 감시 시각이고, 감시 기록이 없으면 비운다(목록이
 * 그 자리에서 `감시 기록이 없어요`라고 말한다).
 */
export function openViolationsAsideText(
  board: Pick<
    CollectionBoardV1Response,
    'openViolationTotal' | 'openViolations' | 'lastEvaluationAt'
  >
): string | undefined {
  if (board.openViolationTotal > board.openViolations.length) {
    return `${groupDigits(board.openViolationTotal)}건 중 ${groupDigits(board.openViolations.length)}건`;
  }
  if (board.lastEvaluationAt === null) return undefined;
  return `마지막 감시 ${clockText(board.lastEvaluationAt)}`;
}

/** 중앙값은 소수 첫째 자리까지 온다(`7.5`). `.0`은 떼고 쉼표를 넣는다. */
export function medianText(median: string): string {
  return `${groupDigits(median.endsWith('.0') ? median.slice(0, -2) : median)}건`;
}
