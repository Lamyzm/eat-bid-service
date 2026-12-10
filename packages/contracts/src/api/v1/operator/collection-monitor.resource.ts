/**
 * @module 책임: 운영자 수집 관제가 읽는 수집 기준(`ingest.collection_source`)·회차(`ingest.run`)·위반(`monitoring.violation`)의 공개 표현을 소유한다(ADR 0092).
 *
 * 화면은 판정하지 않는다. 기준은 표의 행을, 판정은 감시 평가기가 남긴 위반을 그대로 옮긴다(ADR 0092 결정 5). 그래서 이 계약에는
 * "정상/이상" 같은 계산 상태가 없고, 열린 위반과 기준 값과 관측 시각만 있다. 색은 화면이 열린 위반에서 고른다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { canonicalDecimalTextSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";

/** 회차 이력 한 번에 돌려주는 상한이다. poll-open이 하루 70회 돌아 이틀 남짓이다. 더 옛 회차는 Grafana 몫이다. */
export const maxCollectionTicks = 150;
/** 모드 하나의 위반 이력(열린 것과 30일 안에 닫힌 것) 상한이다. */
export const maxCollectionModeViolations = 200;
/** 원장 전체의 열린 위반 상한이다. 2026-12-10 운영 17건이다. */
export const maxOpenViolations = 500;

/** `ingest.run.mode`·`ingest.collection_source.mode` 값이다. 수집기가 소유하는 이름이라 열거로 닫지 않는다. */
const collectionModeTextSchema = z.string().min(1).max(32);
const collectionSourceTextSchema = z.string().min(1).max(32);
const hourOfDaySchema = z.number().int().min(0).max(23);

/** `ingest.collection_source` 한 행이다. 값마다 판정 규칙 버전과 실측 근거가 따라온다 — 화면은 근거 문장을 그대로 보인다. */
export const collectionExpectationSchema = z.strictObject({
  ruleVersion: z.string().min(1).max(32),
  evidence: z.string().min(1).max(4000),
  // 예약 주기. 판정 창 밖의 쉼은 주기로 세지 않는다.
  expectedIntervalMinutes: nonNegativeCountSchema,
  // R1(0건 성공). 0이면 0건이 정상인 모드다.
  minItems: nonNegativeCountSchema,
  // R6(신선도). null이면 이 모드는 신선도로 판정하지 않는다.
  productiveStaleAfterMinutes: nonNegativeCountSchema.nullable(),
  productiveStaleMinRuns: nonNegativeCountSchema,
  // 서울 시각 판정 창. 두 시각이 함께 null이면 하루 종일이다.
  judgeWeekdaysOnly: z.boolean(),
  judgeStartHour: hourOfDaySchema.nullable(),
  judgeEndHour: hourOfDaySchema.nullable(),
}).meta({ id: "CollectionExpectation" });

/**
 * 회차 하나의 결과다. 한 예약 실행(Argo Workflow 하나)이 `ingest.run`에 행 둘을 남기는 일이 있어(#391) 회차는 `workflow_name`으로
 * 묶는다. 이름이 없는 run(손으로 띄운 replay 등)은 run 하나가 회차 하나다.
 *
 * - `published`: 묶음 안에 발행된 run이 있다. 건수는 발행된 run들의 합이다.
 * - `failed`: 발행된 run 없이 실패한 run이 있다. 실패 분류는 가장 늦게 시작한 실패 run의 것이다.
 * - `unfinished`: 끝 기록(발행·실패)이 아직 없다. 실행 중일 수도, 죽은 채 남은 행일 수도 있다 — 둘을 가를 심박 기록이 아직 없다(R7).
 */
const collectionPublishedTickSchema = z.strictObject({
  outcome: z.literal("published"),
  workflowName: z.string().min(1).max(253).nullable(),
  startedAt: instantTextSchema,
  endedAt: instantTextSchema,
  publishedCount: nonNegativeCountSchema,
  excludedCount: nonNegativeCountSchema,
  // 평가기의 "생산적 회차"와 같은 정의다(발행된 run의 기대 건수가 0보다 크다).
  productive: z.boolean(),
}).meta({ id: "CollectionPublishedTick" });

const collectionFailedTickSchema = z.strictObject({
  outcome: z.literal("failed"),
  workflowName: z.string().min(1).max(253).nullable(),
  startedAt: instantTextSchema,
  endedAt: instantTextSchema,
  // dataplane 실패 분류(`SOURCE_CONTRACT` 등)다. 원문 오류는 Argo 기록과 보관 로그에 있다.
  failureCategory: z.string().min(1).max(64),
}).meta({ id: "CollectionFailedTick" });

export { collectionFailedTickSchema, collectionPublishedTickSchema };

export const collectionTickSchema = z.discriminatedUnion("outcome", [
  collectionPublishedTickSchema,
  collectionFailedTickSchema,
  z.strictObject({
    outcome: z.literal("unfinished"),
    workflowName: z.string().min(1).max(253).nullable(),
    startedAt: instantTextSchema,
  }),
]).meta({ id: "CollectionTick" });

export const monitoringViolationSchema = z.strictObject({
  violationId: positiveBigintTextSchema,
  violationKey: z.string().min(1).max(200),
  expectationKey: z.string().min(1).max(64),
  severity: z.enum(["critical", "normal"]),
  title: z.string(),
  detail: z.string(),
  // 저장소 안 runbook 경로와 절이다(`docs/operations/...#...`).
  runbook: z.string(),
  firstSeenAt: instantTextSchema,
  lastSeenAt: instantTextSchema,
  // 평가가 실패해 이전 상태를 물려받은 위반은 `unobserved`다(EAT-242).
  observation: z.enum(["observed", "unobserved"]),
  resolvedAt: instantTextSchema.nullable(),
  lastNotifiedAt: instantTextSchema.nullable(),
}).meta({ id: "MonitoringViolation" });

/** 보드의 모드 한 줄이다. */
export const collectionSourceSummarySchema = z.strictObject({
  collectionSourceId: positiveBigintTextSchema,
  source: collectionSourceTextSchema,
  mode: collectionModeTextSchema,
  expectation: collectionExpectationSchema,
  // 지금(서버 관측 시각) 서울 시각이 판정 창 안인가. 창 밖이면 신선도 기준을 보지 않는다.
  inJudgeWindow: z.boolean(),
  lastTick: collectionTickSchema.nullable(),
  // 평가기와 같은 정의: 발행됐고 기대 건수가 0보다 큰 run의 가장 늦은 시작 시각. 한 번도 없으면 null.
  lastProductiveAt: instantTextSchema.nullable(),
  // 그 뒤로 돈 빈 발행 run 수. 평가기가 `productive_stale_min_runs`와 견주는 값이다.
  emptyPublishedRunsSinceProductive: nonNegativeCountSchema,
  // 마지막으로 발행된 회차. 마지막 회차가 아직 끝나지 않았거나 실패했을 때 "이번 건수"는 이 회차다.
  lastPublishedTick: collectionPublishedTickSchema.nullable(),
  // `lastPublishedTick` 앞의 발행 회차(최대 14) 건수의 중앙값. 표본이 없으면 null.
  previousPublishedMedian: canonicalDecimalTextSchema.nullable(),
  previousPublishedSampleSize: nonNegativeCountSchema,
  lastFailedTick: collectionFailedTickSchema.nullable(),
  failedTicks7d: nonNegativeCountSchema,
  // 이 모드에 붙은 열린 위반 수(위반 key가 `<기대>:<모드>`인 것). 모드 없이 열리는 위반은 원장 목록에만 있다.
  openViolationCount: nonNegativeCountSchema,
}).meta({ id: "CollectionSourceSummary" });

export type CollectionExpectation = z.infer<typeof collectionExpectationSchema>;
export type CollectionPublishedTick = z.infer<typeof collectionPublishedTickSchema>;
export type CollectionFailedTick = z.infer<typeof collectionFailedTickSchema>;
export type CollectionTick = z.infer<typeof collectionTickSchema>;
export type MonitoringViolation = z.infer<typeof monitoringViolationSchema>;
export type CollectionSourceSummary = z.infer<typeof collectionSourceSummarySchema>;
