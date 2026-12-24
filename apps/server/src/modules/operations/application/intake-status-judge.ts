/**
 * @module 책임: 갈래 하나의 수집 사실에서 `fresh`·`collecting`·`late`·`unknown`을 고르는 판정 규칙과 그 문턱 상수를 한 곳에 소유한다(ADR 0121 결정 5).
 *
 * 화면의 `수집 늦음` 표지는 문턱 숫자를 갖지 않는다. 성수기 회차 길이(#907) 조사가 끝나면 이 파일의 상수만 고친다.
 */
import { Temporal } from "@eatbid/domain";

import type { IntakeLaneRecord } from "./intake-status-reader";

export type IntakeStateValue = "fresh" | "collecting" | "late" | "unknown";

/** 마지막 발행 회차가 끝나고 이만큼 지나면 늦을 수 있다(사장님 12-14 답 3). */
export const INTAKE_PUBLISHED_STALE_AFTER = Temporal.Duration.from({ minutes: 30 });
/**
 * 도는 회차가 이만큼 넘게 돌면 늦음이다. 성수기 정상 회차가 40~66분 걸려(#907) 끝난 회차 기준 30분만 보면 성수기 아침마다
 * 정상 수집이 `수집 늦음`으로 뜬다 — 그래서 도는 회차가 있으면 이 문턱까지 기다린다.
 */
export const INTAKE_RUNNING_OVERDUE_AFTER = Temporal.Duration.from({ minutes: 90 });
/**
 * 늦음을 내는 업무 시간(서울, 시작 포함·끝 제외)이다(ADR 0121 결정 5). 수집은 매일 24시간 돌므로(ADR 0133) 요일은 가리지 않는다 — 주말
 * 낮에 회차가 멈춘 것도 늦음이다. 밤에는 새 공고와 결과가 거의 없어 화면에 늦음을 내지 않고, 멈춤은 감시(`capture-freshness`)가 알린다.
 */
export const INTAKE_BUSINESS_START_HOUR = 7;
export const INTAKE_BUSINESS_END_HOUR = 21;

const SEOUL = "Asia/Seoul";

function lateMayShow(now: Temporal.Instant): boolean {
  const { hour } = now.toZonedDateTimeISO(SEOUL);
  return hour >= INTAKE_BUSINESS_START_HOUR && hour < INTAKE_BUSINESS_END_HOUR;
}

function stillAhead(instant: Temporal.Instant, now: Temporal.Instant): boolean {
  return Temporal.Instant.compare(instant, now) > 0;
}

export function judgeIntakeLane(lane: IntakeLaneRecord, now: Temporal.Instant): IntakeStateValue {
  if (lane.modes.length === 0) return "unknown";
  const running = lane.runningSince !== null && stillAhead(lane.runningSince.add(INTAKE_RUNNING_OVERDUE_AFTER), now);
  if (running) return "collecting";
  const published = lane.lastPublishedAt !== null && stillAhead(lane.lastPublishedAt.add(INTAKE_PUBLISHED_STALE_AFTER), now);
  if (published) return "fresh";
  // 여기 닿았으면 끝난 회차가 30분 넘게 없고, 도는 회차가 없거나 90분을 넘었다.
  return lateMayShow(now) ? "late" : "fresh";
}
