/**
 * @module 책임: 개찰한 공고의 명단과 추첨을 화면에 여는 시각(개찰 예정 + 20분)의 판정 하나를 소유한다. 결과·명단 묶음·학교 회차·하루 개찰 응답이
 * 이 판정을 함께 쓴다 — 두 벌이면 같은 공고의 명단이 화면마다 다른 시각에 열린다.
 */
import { Temporal } from "@eatbid/domain";

/**
 * eaT가 개찰 뒤 명단을 공개하기까지 기다리는 시간이다. 실측은 21~24분이고(공유 노트 eaT 명단 공개 시각), 그보다 이르게 받은 사실은
 * 롤백·재처리처럼 그 시각에 화면이 알 수 없었던 사실이다. 12-14 결정 9가 이 경계 전에는 결과를 보이지 않기로 했다.
 */
export const ROSTER_PUBLISH_DELAY = Temporal.Duration.from({ minutes: 20 });

/**
 * 명단·고른 번호·예비가격 후보를 열어도 되는가. 개찰 예정 시각을 모르면 열지 않는다 — 마감이 지났다고 말할 근거가 없는 공고의 값은 다른
 * 업체의 입찰에 쓰일 수 있다(ADR 0134 결정 5).
 */
export function rosterPublished(scheduledOpeningAt: Temporal.Instant | null, asOf: Temporal.Instant): boolean {
  return scheduledOpeningAt !== null && Temporal.Instant.compare(asOf, scheduledOpeningAt.add(ROSTER_PUBLISH_DELAY)) >= 0;
}

/**
 * 지금 명단을 열어도 되는 가장 늦은 개찰 예정 시각이다. 날마다의 공개된 공고 수처럼 SQL이 묶어 세는 조회가 `opened_at <= 이 값`으로 쓴다 — 조회마다
 * 20분을 따로 빼면 경계가 두 벌이 된다.
 */
export function latestPublishedOpening(asOf: Temporal.Instant): Temporal.Instant {
  return asOf.subtract(ROSTER_PUBLISH_DELAY);
}
