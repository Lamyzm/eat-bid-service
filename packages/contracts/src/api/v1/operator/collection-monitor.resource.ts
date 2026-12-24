/**
 * @module 책임: 운영자 수집 관제가 읽는 수집 기준(`ingest.collection_source`)·회차(`ingest.run`)·위반(`monitoring.violation`)의 공개 표현을 소유한다(ADR 0092).
 *
 * 화면은 판정하지 않는다. 기준은 표의 행을, 판정은 감시 평가기가 남긴 위반을 그대로 옮긴다(ADR 0092 결정 5). 그래서 이 계약에는
 * "정상/이상" 같은 계산 상태가 없고 기준 값·관측 시각·열린 위반만 있다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { canonicalDecimalTextSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";

/** 회차 이력 한 번에 돌려주는 상한이다. 하루에 poll-open이 144회, poll-results가 288회 돌아 각각 하루와 반나절 남짓이다. 더 옛 회차는 Grafana 몫이다. */
export const maxCollectionTicks = 150;
/** 열린 위반을 싣는 상한이다. 넘으면 critical·최근 것부터 싣고 전체 수는 따로 준다. 2026-12-10 운영 17건이다. */
export const maxOpenViolations = 200;
/**
 * 상세 회차 이력의 최근 창(일)이다. 창 안에 발행 회차가 15개 못 되면 직전 발행 15회까지 넓힌다(드물게 도는 모드). 요약 값(마지막 회차·
 * 중앙값·끝 기록 없는 회차)은 창과 상관없이 모드의 run 전체에서 읽는다 — 오래 멈춘 run이 창 밖으로 밀려 사라지면 안 된다.
 */
export const collectionTickWindowDays = 30;

// 수집기가 소유하는 이름이라 열거로 닫지 않는다. 길이는 DB 열(varchar 32)과 같다.
const collectionModeTextSchema = z.string().min(1).max(32);
const collectionSourceTextSchema = z.string().min(1).max(32);
const hourOfDaySchema = z.number().int().min(0).max(23);
// DB가 text라 길이 상한을 두지 않는다 — 한 행이 계약 밖이면 보드 전체가 실패한다.
const workflowNameSchema = z.string().nullable();
// 한 회차의 run이다. 보통 하나나 둘(#391)이고, 상한은 재시도가 겹쳐도 넘지 않을 값이다.
const runIdsSchema = z.array(z.uuid()).min(1).max(100);

/** `ingest.collection_source` 한 행이다. 값마다 판정 규칙 버전과 실측 근거가 따라온다 — 화면은 근거 문장을 그대로 보인다. */
export const collectionExpectationSchema = z.strictObject({
  ruleVersion: z.string().max(32),
  evidence: z.string(),
  // 예약 주기(분). 판정 창 밖의 쉼은 주기로 세지 않는다.
  expectedIntervalMinutes: nonNegativeCountSchema,
  // R1(0건 성공). 0이면 0건이 정상인 모드다.
  minItems: nonNegativeCountSchema,
  // R6(신선도, 분). null이면 이 모드는 신선도로 판정하지 않는다(창이 있을 때만 도는 backfill·replay 등). 화면은 경과를 주기로
  // 나눠 색을 칠하지 않는다 — 기준은 이 값 하나다.
  productiveStaleAfterMinutes: nonNegativeCountSchema.nullable(),
  productiveStaleMinRuns: nonNegativeCountSchema,
  // R6 신선도의 서울 시각 판정 창. 두 시각이 함께 null이면 하루 종일이다. 다른 기대(`capture-freshness` 등)의 창과는 다를 수 있다.
  judgeWeekdaysOnly: z.boolean(),
  judgeStartHour: hourOfDaySchema.nullable(),
  judgeEndHour: hourOfDaySchema.nullable(),
}).meta({ id: "CollectionExpectation" });

const collectionPublishedTickSchema = z.strictObject({
  outcome: z.literal("published"),
  workflowName: workflowNameSchema,
  runIds: runIdsSchema,
  startedAt: instantTextSchema,
  endedAt: instantTextSchema,
  publishedCount: nonNegativeCountSchema,
  excludedCount: nonNegativeCountSchema,
  // 발행된 run의 기대 건수 합(= 발행 + 제외). 전부 제외된 회차도 생산적으로 세는 까닭이 이 값이다.
  expectedCount: nonNegativeCountSchema,
  // 상세를 낸 회차인가(발행된 run의 기대 건수가 0보다 크다). 평가기는 `minItems`가 0인 모드에서 목록이 달라진 0건 회차도 살아 있는
  // 것으로 치므로(ADR 0136) 이 값이 false라고 이상은 아니다.
  productive: z.boolean(),
}).meta({ id: "CollectionPublishedTick" });

const collectionFailedTickSchema = z.strictObject({
  outcome: z.literal("failed"),
  workflowName: workflowNameSchema,
  runIds: runIdsSchema,
  startedAt: instantTextSchema,
  endedAt: instantTextSchema,
  // dataplane 실패 분류(`SOURCE_CONTRACT` 등)다. 원문 오류는 Argo 기록과 보관 로그에 있다.
  failureCategory: z.string().max(64),
}).meta({ id: "CollectionFailedTick" });

/**
 * 끝 기록(발행·실패)이 없는 회차다. 실행 중인지 죽은 채 남았는지는 판정하지 않고 run 상태를 그대로 싣는다 — 회차 안에 `running`이
 * 하나라도 있으면 `running`(수집 중), 없고 `planned`가 있으면 `planned`(시작 전), 아니면 `validated`(발행 대기)다. 한 회차의 run
 * 둘은 시작 시각이 같아 시각으로는 고를 수 없다. 둘을 가를 심박 기록(R7)은 run에 아직 없다.
 */
const collectionUnfinishedTickSchema = z.strictObject({
  outcome: z.literal("unfinished"),
  workflowName: workflowNameSchema,
  runIds: runIdsSchema,
  startedAt: instantTextSchema,
  runStatus: z.enum(["planned", "running", "validated"]),
}).meta({ id: "CollectionUnfinishedTick" });

export { collectionFailedTickSchema, collectionPublishedTickSchema, collectionUnfinishedTickSchema };

/**
 * 회차 하나다. 한 예약 실행(Argo Workflow 하나)이 `ingest.run`에 행 둘을 남기는 일이 있어(#391) 회차는 `workflow_name`으로 묶는다.
 * 이름이 없는 run(손으로 띄운 replay 등)은 run 하나가 회차 하나다. 발행 run이 있으면 발행, 없고 실패 run이 있으면 실패, 둘 다 없으면
 * 끝 기록 없음이다.
 */
export const collectionTickSchema = z.discriminatedUnion("outcome", [
  collectionPublishedTickSchema,
  collectionFailedTickSchema,
  collectionUnfinishedTickSchema,
]).meta({ id: "CollectionTick" });

/**
 * 원장의 위반 한 줄이다. 어느 수집 모드의 것인지는 싣지 않는다 — 원장에 모드 열이 없고, 위반 key 문자열을 다시 조립해 모드와 맞추면
 * 문자열이 정체성이 된다(AGENTS 2). 모드에 붙이는 일은 평가기가 구조화된 열을 남긴 뒤에 한다.
 */
export const monitoringViolationSchema = z.strictObject({
  violationId: positiveBigintTextSchema,
  violationKey: z.string().max(200),
  expectationKey: z.string().max(64),
  severity: z.enum(["critical", "normal"]),
  title: z.string(),
  detail: z.string(),
  // 저장소 안 runbook 경로와 절이다(`docs/operations/...#...`).
  runbook: z.string(),
  firstSeenAt: instantTextSchema,
  lastSeenAt: instantTextSchema,
  // 평가가 실패해 이전 상태를 물려받은 위반은 `unobserved`다(EAT-242).
  observation: z.enum(["observed", "unobserved"]),
  lastNotifiedAt: instantTextSchema.nullable(),
}).meta({ id: "MonitoringViolation" });

/** 보드의 모드 한 줄이다. */
export const collectionSourceSummarySchema = z.strictObject({
  collectionSourceId: positiveBigintTextSchema,
  source: collectionSourceTextSchema,
  mode: collectionModeTextSchema,
  expectation: collectionExpectationSchema,
  // 지금(서버 관측 시각) 서울 시각이 R6 신선도 판정 창 안인가. 이 모드를 신선도로 판정하지 않으면(`productiveStaleAfterMinutes`
  // null) null이다 — 창이 없는 모드에 "창 안"이라 하면 판정 중인 것처럼 읽힌다.
  inJudgeWindow: z.boolean().nullable(),
  lastTick: collectionTickSchema.nullable(),
  // 마지막으로 발행된 회차. 마지막 회차가 아직 끝나지 않았거나 실패했을 때 "이번 건수"는 이 회차다.
  lastPublishedTick: collectionPublishedTickSchema.nullable(),
  // 발행됐고 기대 건수가 0보다 큰 run의 가장 늦은 시작 시각(기간 제한 없음). 한 번도 없으면 null. `minItems`가 0인 모드는 평가기가 목록
  // 변화도 함께 보므로(ADR 0136) 이 시각이 `productiveStaleAfterMinutes`를 넘겨도 위반이 없을 수 있다.
  lastProductiveAt: instantTextSchema.nullable(),
  // 그 뒤로 돈 빈 발행 run 수. 평가기는 목록이 마지막으로 달라진 회차 뒤만 세므로(ADR 0136) `productive_stale_min_runs`와 견주는 값은 이보다
  // 작을 수 있다.
  emptyPublishedRunsSinceProductive: nonNegativeCountSchema,
  // `lastPublishedTick` 앞의 발행 회차(최대 14) 건수의 중앙값. 표본이 없으면 null.
  previousPublishedMedian: canonicalDecimalTextSchema.nullable(),
  previousPublishedSampleSize: nonNegativeCountSchema,
  lastFailedTick: collectionFailedTickSchema.nullable(),
  failedTicks7d: nonNegativeCountSchema,
  // 끝 기록 없는 예약 실행(이름 있는 회차) 수와 그중 가장 오래된 것(창과 상관없이). 지금 도는 회차 하나는 정상이다.
  unfinishedTickCount: nonNegativeCountSchema,
  oldestUnfinishedTick: collectionUnfinishedTickSchema.nullable(),
  // 끝 기록 없는 이름 없는 run 수. `workflow_name`이 생기기 전 회차가 남긴 짝 행과 손으로 띄운 run이다 — 위 수와 섞으면 옛 잔여
  // 수백 개에 새로 멈춘 회차가 묻힌다.
  unnamedUnfinishedRunCount: nonNegativeCountSchema,
}).meta({ id: "CollectionSourceSummary" });

export type CollectionExpectation = z.infer<typeof collectionExpectationSchema>;
export type CollectionPublishedTick = z.infer<typeof collectionPublishedTickSchema>;
export type CollectionFailedTick = z.infer<typeof collectionFailedTickSchema>;
export type CollectionUnfinishedTick = z.infer<typeof collectionUnfinishedTickSchema>;
export type CollectionTick = z.infer<typeof collectionTickSchema>;
export type MonitoringViolation = z.infer<typeof monitoringViolationSchema>;
export type CollectionSourceSummary = z.infer<typeof collectionSourceSummarySchema>;
