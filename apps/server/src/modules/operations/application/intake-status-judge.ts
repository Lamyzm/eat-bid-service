/**
 * @module 책임: 갈래 하나의 수집 사실에서 `fresh`·`collecting`·`late`·`unknown`을 고르는 판정 규칙과 그 문턱 상수를 한 곳에 소유한다(ADR 0121 결정 5).
 *
 * 화면은 문턱 숫자를 갖지 않는다. 성수기 회차 길이(#907) 조사가 끝나면 이 파일의 상수만 고친다.
 */
import { Temporal } from "@eatbid/domain";

import type { IntakeJudgeWindowRecord, IntakeLaneRecord } from "./intake-status-reader";

export type IntakeStateValue = "fresh" | "collecting" | "late" | "unknown";

/** 마지막 발행 회차가 끝나고 이만큼 지나면 늦을 수 있다(사장님 12-14 답 3). */
export const INTAKE_PUBLISHED_STALE_AFTER = Temporal.Duration.from({ minutes: 30 });
/**
 * 도는 회차가 이만큼 넘게 돌면 늦음이다. 성수기 정상 회차가 40~66분 걸려(#907) 끝난 회차 기준 30분만 보면 성수기 아침마다
 * 정상 수집이 `수집 늦음`으로 뜬다 — 그래서 도는 회차가 있으면 이 문턱까지 기다린다.
 */
export const INTAKE_RUNNING_OVERDUE_AFTER = Temporal.Duration.from({ minutes: 90 });
/** 늦음을 내는 업무 시간(서울, 시작 포함·끝 제외). 이 밖에는 회차가 원래 드물어 늦음과 쉼을 가를 수 없다(ADR 0121 결정 5). */
export const INTAKE_BUSINESS_START_HOUR = 7;
export const INTAKE_BUSINESS_END_HOUR = 21;

const SEOUL = "Asia/Seoul";

/** 감시 평가기·운영자 관제와 같은 판정 창 정의다: 평일만 보는 모드는 월~금, 시각 범위는 양끝 포함. */
function inJudgeWindow(window: IntakeJudgeWindowRecord, local: Temporal.ZonedDateTime): boolean {
  if (window.judgeWeekdaysOnly && local.dayOfWeek > 5) return false;
  if (window.judgeStartHour === null || window.judgeEndHour === null) return true;
  return local.hour >= window.judgeStartHour && local.hour <= window.judgeEndHour;
}

/**
 * 늦음은 업무 시간 안이면서 갈래의 모드 하나라도 예약상 돌아야 하는 때에만 낸다. ADR이 정한 07~21시는 "이 밖에는 내지 않는다"는
 * 상한이고, 수집 기준 행의 판정 창(예약 시각표와 같이 관리됨)으로 더 좁힌다 — 주말과 첫 예약 전 아침(07~08시)에 정상인 쉼을
 * 늦음으로 그리지 않기 위해서다.
 */
function lateMayShow(lane: IntakeLaneRecord, now: Temporal.Instant): boolean {
  const local = now.toZonedDateTimeISO(SEOUL);
  if (local.hour < INTAKE_BUSINESS_START_HOUR || local.hour >= INTAKE_BUSINESS_END_HOUR) return false;
  return lane.modes.some((window) => inJudgeWindow(window, local));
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
  return lateMayShow(lane, now) ? "late" : "fresh";
}
