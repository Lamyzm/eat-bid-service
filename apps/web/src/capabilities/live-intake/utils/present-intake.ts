/**
 * @module 책임: 서버가 판정한 수집 상태와 받은 줄 묶음을 머리·줄 표지의 글로 고른다(web redesign 02 §2.4·§2.5). 판정은 하지 않는다.
 *
 * 경과는 응답의 `asOf`(서버가 읽고 판정한 시각)에서 센다. 브라우저 시계를 읽지 않으므로 글은 표지를 다시 읽을 때만 바뀌고, 같은
 * 응답으로 다시 그려도 흔들리지 않는다. 문턱(30분·90분)은 서버 상수라 여기 없다 — 들어온 줄 표지 수명만 `time-policy`가 소유한다.
 */
import { Temporal } from '@eatbid/domain';
import { CUSTOMER_STATES, customerStateCopy, minutesBetween } from '@eatbid/state-words';

import type { IntakeLaneStatus } from '@/api/intake';
import { groupDigits } from '@/shared/lib/number-format';
import { intakePoll } from '@/shared/lib/time-policy';

const SEOUL = 'Asia/Seoul';
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const DAY_TEXT_FROM = 2 * MINUTES_PER_DAY;

/** 무엇이 들어오는 목록인가. 넣을 공고는 `공고`, 결과는 `결과`다. 문장 꼴이 이 둘로 정해져 있어 자유 문자열을 받지 않는다. */
export type IntakeNoun = '공고' | '결과';

const NOUN_COPY: Readonly<
  Record<
    IntakeNoun,
    {
      readonly arrived: (count: string) => string;
      readonly outside: (count: string) => string;
      readonly queued: (count: string) => string;
      readonly reload: string;
    }
  >
> = {
  공고: {
    arrived: (count) => `새 공고 ${count}건 들어옴`,
    outside: (count) => `새 공고 ${count}건 · 조건에 안 맞아 숨김`,
    queued: (count) => `새 공고 ${count}건 · 맨 위로`,
    reload: '새 공고 불러오기'
  },
  결과: {
    arrived: (count) => `새 결과 ${count}건 들어옴`,
    outside: (count) => `새 결과 ${count}건 · 조건에 안 맞아 숨김`,
    queued: (count) => `새 결과 ${count}건 · 맨 위로`,
    reload: '새 결과 불러오기'
  }
};

export type IntakeLaneView =
  | { readonly kind: 'quiet'; readonly text: string }
  | { readonly kind: 'collecting'; readonly text: string }
  | {
      readonly kind: 'late';
      readonly label: string;
      readonly text: string;
      readonly actionLabel: string;
    }
  | { readonly kind: 'unknown'; readonly text: string };

/** 늦음의 할 일(새 창 `eaT에서 확인`)은 사전이 소유한다. 주소는 화면 쪽 `external-urls`가 가진다. */
const LATE_ACTION_LABEL = CUSTOMER_STATES['intake.late'].actions[0]?.label ?? '';

const instant = (text: string): Temporal.Instant => Temporal.Instant.from(text);

/** `방금 전`·`12분 전`·`3시간 전`·`2일 전`. 내림한다 — 반올림하면 29.6분이 30분 문턱과 같아 보인다. 이틀이 넘으면 날로 센다. */
export function agoText(from: string, asOf: string): string {
  const minutes = minutesBetween(instant(from), instant(asOf));
  if (minutes < 1) return '방금 전';
  if (minutes < MINUTES_PER_HOUR) return `${minutes}분 전`;
  if (minutes < DAY_TEXT_FROM) return `${Math.floor(minutes / MINUTES_PER_HOUR)}시간 전`;
  return `${groupDigits(Math.floor(minutes / MINUTES_PER_DAY))}일 전`;
}

/**
 * 한 갈래의 머리 글. `수집 중`은 오늘 수집 머리만 띄운다 — 결과·넣을 공고는 도는 회차가 있어도 보통과 같게 마지막 수집 시각을 쓴다
 * (02 §2.5). 표지 자체를 못 읽었으면 `lane`이 `null`이고 `intake.unknown`이다.
 */
export function presentIntakeLane(
  lane: IntakeLaneStatus | null,
  asOf: string | null,
  options: { readonly showCollecting: boolean }
): IntakeLaneView {
  const unknown = { kind: 'unknown', text: customerStateCopy('intake.unknown').title } as const;
  if (lane === null || asOf === null || lane.state === 'unknown') return unknown;
  if (lane.state === 'late') {
    const copy = customerStateCopy('intake.late', {
      lastPublishedAt: lane.lastPublishedAt === null ? null : instant(lane.lastPublishedAt),
      asOf: instant(asOf)
    });
    return {
      kind: 'late',
      label: copy.label ?? '',
      text: copy.title,
      actionLabel: LATE_ACTION_LABEL
    };
  }
  if (lane.state === 'collecting' && options.showCollecting && lane.runningSince !== null) {
    const now = instant(asOf).toZonedDateTimeISO(SEOUL);
    const copy = customerStateCopy('intake.collecting', {
      startedAt: instant(lane.runningSince).toZonedDateTimeISO(SEOUL),
      today: now.toPlainDate()
    });
    return { kind: 'collecting', text: copy.title };
  }
  if (lane.lastPublishedAt === null) return unknown;
  return { kind: 'quiet', text: `마지막 수집 ${agoText(lane.lastPublishedAt, asOf)}` };
}

/** 받은 줄 묶음 하나. `asOf`는 그 묶음을 받은 표지의 시각이다. */
export interface ArrivalBatch {
  readonly id: number;
  readonly count: number;
  readonly asOf: string;
}

/**
 * `role="status"`에 들어가는 건수 문장. 건수가 바뀔 때만 글이 바뀌어야 낭독기가 분마다 다시 읽지 않는다 — 그래서 경과를 넣지 않는다.
 * 수집 뒤 30분이 지난 묶음은 문장을 거둔다(빈 글).
 */
export function arrivedSentence(
  noun: IntakeNoun,
  batch: ArrivalBatch | null,
  asOf: string | null
): string {
  if (batch === null || batch.count === 0 || asOf === null) return '';
  if (!withinArrivalLife(batch.asOf, asOf)) return '';
  return NOUN_COPY[noun].arrived(groupDigits(batch.count));
}

export function outsideText(noun: IntakeNoun, count: number): string {
  return NOUN_COPY[noun].outside(groupDigits(count));
}

export function reloadText(noun: IntakeNoun): string {
  return NOUN_COPY[noun].reload;
}

/** `새 공고 3건 · 맨 위로`. 멈췄거나 목록을 읽는 동안 기다리는 줄 수다. */
export function queuedText(noun: IntakeNoun, count: number): string {
  return NOUN_COPY[noun].queued(groupDigits(count));
}

function withinArrivalLife(arrivedAt: string, asOf: string): boolean {
  const life = Temporal.Duration.from({ milliseconds: intakePoll.arrivalLife });
  return Temporal.Instant.compare(instant(arrivedAt).add(life), instant(asOf)) > 0;
}

/** 줄 표지 `방금 들어옴`·`12분 전 들어옴`. 수집 뒤 30분이 지나면 표지를 떼므로 `null`이다. 들어온 시각이 없는 줄(첫 build)도 `null`이다. */
export function arrivedMarkText(arrivedAt: string | null, asOf: string | null): string | null {
  if (arrivedAt === null || asOf === null || !withinArrivalLife(arrivedAt, asOf)) return null;
  const minutes = minutesBetween(instant(arrivedAt), instant(asOf));
  return minutes < 1 ? '방금 들어옴' : `${minutes}분 전 들어옴`;
}
