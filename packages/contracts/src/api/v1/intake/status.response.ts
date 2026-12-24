/** @module 책임: 수집 표지(`intake.status`) 공개 V1 응답의 갈래 상태·활성 build·읽은 시각 schema를 소유한다(ADR 0121 결정 4·5). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";

/**
 * 서버가 판정한 수집 상태다. 화면의 `수집 늦음` 표지는 문턱 숫자를 갖지 않고 이 값만 그린다(ADR 0121 결정 5).
 * - `fresh`: 마지막 발행 회차가 끝난 지 30분 안이거나, 업무 시간(07~21시 KST) 밖이라 늦음을 판정하지 않는다.
 * - `collecting`: 도는 회차가 있고 시작 90분 안이다.
 * - `late`: 업무 시간 안에서 요일과 상관없이 마지막 발행 회차 끝 + 30분이 지났고, 도는 회차가 없거나 도는 회차가 90분을 넘었다.
 *   #907 결과 전까지 화면 문구는 `N분째 끝난 회차 없음`이고 N은 `asOf − lastPublishedAt`이다(`lastPublishedAt`이 없으면 N 없이).
 * - `unknown`: 이 갈래를 판정할 수집 기준 행이 없다. 표지 자체를 못 읽은 503도 화면은 이 갈래로 그린다.
 */
export const intakeStateSchema = z.enum(["fresh", "collecting", "late", "unknown"]);
export type IntakeState = z.infer<typeof intakeStateSchema>;

export const intakeLaneStatusSchema = z.strictObject({
  state: intakeStateSchema,
  // 이 갈래에서 마지막으로 발행된 회차가 끝난 시각이다. 화면의 `마지막 수집 N분 전`이 이 값과 `asOf`로 센다. 한 번도 없으면 null.
  lastPublishedAt: instantTextSchema.nullable(),
  // 지금 도는 회차(가장 먼저 시작한 것)의 시작 시각이다. 화면의 `수집 중 · 10:05 시작`이 이 값이다. 도는 회차가 없으면 null.
  runningSince: instantTextSchema.nullable(),
}).meta({ id: "EatbidApiV1IntakeLaneStatus" });
export type IntakeLaneStatus = z.infer<typeof intakeLaneStatusSchema>;

/**
 * 화면이 실제로 읽는 활성 mart build다. 새 공고 줄은 run이 발행돼도 build가 바뀌기 전에는 없으므로 "새 줄이 있다"를 `openAuctionBuildId`의
 * 변화로 판정한다(ADR 0121 결정 4). 결과 줄은 build 뒤의 수집도 바로 읽으므로(ADR 0139) `roundSummaryBuildId`나 `resultsThrough` 가운데 하나가
 * 바뀌면 새로 읽는다. 활성 build가 아직 없으면 null.
 */
export const intakeVisibleBuildsSchema = z.strictObject({
  openAuctionBuildId: positiveBigintTextSchema.nullable(),
  roundSummaryBuildId: positiveBigintTextSchema.nullable(),
  /**
   * 화면이 담은 마지막 새 공고 수집 회차가 끝난 시각이다(`include=visible-through`, 화면 `○○까지 반영`, #1243). 새 공고 회차(정리 회차 포함)
   * 가운데 활성 build를 **계산하기 시작한 시각** 앞에 발행을 끝낸 가장 늦은 회차다. `lastPublishedAt`(마지막으로 끝난 회차)과 다르다 — 회차가
   * 끝나도 build가 서기 전에는 화면에 없다. build의 `as_of`를 쓰지 않는 까닭은 그 값이 build를 촉발한 회차의 계획 시각이라 그 회차 자신을 빼고,
   * 다른 갈래의 회차나 재처리로 build가 서도 앞으로 가지 않아야 하는데 시작 시각과 갈래 회차로 고르면 그 갈래가 멈춘 동안 이 값도 멈춘다.
   * 활성 build나 그런 회차가 없으면 null이다.
   */
  noticesThrough: instantTextSchema.nullable().optional(),
  /**
   * 결과를 싣는 정기 수집(`poll-results`·`poll-open`·`daily-reconcile`) 가운데 **마지막 발행이 끝난 시각**이다(`include=visible-through`). 이때까지
   * 발행을 끝낸 결과는 build에 있든 없든 홈·전국 소식·결과 장부의 숫자에 모두 들어 있다(ADR 0139). 그 응답들의 `collected.resultsThrough`와 같은
   * 식으로 내므로 화면은 이 값이 받은 응답의 값보다 늦으면 다시 읽는다. `results.lastPublishedAt`은 반영을 시작한 시각이라 이 값보다 이르다. 새 결과가
   * 없던 회차에서도 앞으로 간다. 재처리와 백필은 세지 않는다. 활성 build나 그런 발행이 없으면 null이다.
   */
  resultsThrough: instantTextSchema.nullable().optional(),
}).meta({ id: "EatbidApiV1IntakeVisibleBuilds" });
export type IntakeVisibleBuilds = z.infer<typeof intakeVisibleBuildsSchema>;

export const intakeStatusV1ResponseSchema = z.strictObject({
  // 새 공고 갈래와 개찰 결과 갈래다.
  notices: intakeLaneStatusSchema,
  results: intakeLaneStatusSchema,
  visible: intakeVisibleBuildsSchema,
  // 서버가 읽고 판정한 시각이다. 화면의 경과 시간은 브라우저 시계가 아니라 이 시각으로 센다 — 판정 근거와 같은 "지금"이어야 한다.
  asOf: instantTextSchema,
}).meta({ id: "EatbidApiV1IntakeStatus" });
export type IntakeStatusV1Response = z.infer<typeof intakeStatusV1ResponseSchema>;
