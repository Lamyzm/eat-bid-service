/**
 * @module 책임: 운영자 수집 관제가 읽는 수집 기준·회차·위반 record와 그것을 읽는 port를 정의한다(ADR 0092, #574).
 *
 * reader는 사실을 옮길 뿐 판정하지 않는다. 기준은 `ingest.collection_source` 행, 관측은 `ingest.run`, 판정은 감시 평가기가 남긴
 * `monitoring.violation`(과 평가기가 돈 시각 `monitoring.round`)이다(ADR 0092 결정 5). "생산적 회차"·"빈 발행 회차"·"판정 창 안"은 평가기 SQL과 같은 정의로 읽는다 —
 * 정의가 둘이 되면 화면과 경보가 서로 다른 말을 한다. 정의를 바꿀 때는 `monitoring/expectations.py`와 함께 바꾼다. 하나만 다르다: 평가기는 `minItems`가
 * 0인 모드에서 목록이 달라진 0건 회차도 살아 있는 것으로 치고, API 역할은 목록 원본을 읽지 못해 상세를 낸 회차만 센다(ADR 0136).
 */
import type { CanonicalDecimal, Temporal } from "@eatbid/domain";

/** `ingest.collection_source` 한 행의 기준 값이다. 분 단위 정수이고 단위는 이름이 말한다. */
export interface CollectionExpectationRecord {
  readonly ruleVersion: string;
  readonly evidence: string;
  readonly expectedIntervalMinutes: number;
  readonly minItems: number;
  readonly productiveStaleAfterMinutes: number | null;
  readonly productiveStaleMinRuns: number;
  readonly judgeWeekdaysOnly: boolean;
  readonly judgeStartHour: number | null;
  readonly judgeEndHour: number | null;
}

export interface CollectionPublishedTickRecord {
  readonly outcome: "published";
  readonly workflowName: string | null;
  readonly runIds: readonly string[];
  readonly startedAt: Temporal.Instant;
  readonly endedAt: Temporal.Instant;
  readonly publishedCount: number;
  readonly excludedCount: number;
  readonly expectedCount: number;
  readonly productive: boolean;
}

export interface CollectionFailedTickRecord {
  readonly outcome: "failed";
  readonly workflowName: string | null;
  readonly runIds: readonly string[];
  readonly startedAt: Temporal.Instant;
  readonly endedAt: Temporal.Instant;
  readonly failureCategory: string;
}

/**
 * 회차 하나다. 예약 실행 하나가 run 행 둘을 남기는 일이 있어(#391) `workflow_name`으로 묶고, 이름이 없는 run은 run 하나가 회차다.
 * 발행이 하나라도 있으면 발행, 없고 실패가 있으면 실패, 둘 다 없으면 끝 기록 없음이다.
 */
export interface CollectionUnfinishedTickRecord {
  readonly outcome: "unfinished";
  readonly workflowName: string | null;
  readonly runIds: readonly string[];
  readonly startedAt: Temporal.Instant;
  /** running > planned > validated 순으로 회차 안 run 상태를 고른다. 살아 있는지는 판정하지 않는다(심박 기록 R7이 run에 아직 없다). */
  readonly runStatus: "planned" | "running" | "validated";
}

export type CollectionTickRecord = CollectionPublishedTickRecord | CollectionFailedTickRecord | CollectionUnfinishedTickRecord;

export interface CollectionSourceSummaryRecord {
  readonly collectionSourceId: bigint;
  readonly source: string;
  readonly mode: string;
  readonly expectation: CollectionExpectationRecord;
  /** 신선도로 판정하지 않는 모드는 null. */
  readonly inJudgeWindow: boolean | null;
  readonly lastTick: CollectionTickRecord | null;
  readonly lastPublishedTick: CollectionPublishedTickRecord | null;
  readonly lastProductiveAt: Temporal.Instant | null;
  readonly emptyPublishedRunsSinceProductive: number;
  /** 소수 첫째 자리까지다(정수 건수의 중앙값은 .0 또는 .5). */
  readonly previousPublishedMedian: CanonicalDecimal | null;
  readonly previousPublishedSampleSize: number;
  readonly lastFailedTick: CollectionFailedTickRecord | null;
  readonly failedTicks7d: number;
  readonly unfinishedTickCount: number;
  readonly oldestUnfinishedTick: CollectionUnfinishedTickRecord | null;
  readonly unnamedUnfinishedRunCount: number;
}

export interface MonitoringViolationRecord {
  readonly violationId: bigint;
  readonly violationKey: string;
  readonly expectationKey: string;
  readonly severity: "critical" | "normal";
  readonly title: string;
  readonly detail: string;
  readonly runbook: string;
  readonly firstSeenAt: Temporal.Instant;
  readonly lastSeenAt: Temporal.Instant;
  readonly observation: "observed" | "unobserved";
  readonly lastNotifiedAt: Temporal.Instant | null;
}

export interface CollectionBoardRecord {
  readonly sources: readonly CollectionSourceSummaryRecord[];
  /** 감시 평가기가 마지막으로 돈 시각. 한 번도 돌지 않았으면 null. */
  readonly lastEvaluationAt: Temporal.Instant | null;
  readonly openViolationTotal: number;
  /** critical 먼저, 그 안에서 최근에 처음 본 것부터 상한까지. */
  readonly openViolations: readonly MonitoringViolationRecord[];
}

export interface CollectionSourceDetailRecord {
  readonly summary: CollectionSourceSummaryRecord;
  readonly ticks: readonly CollectionTickRecord[];
}

export interface CollectionMonitorReader {
  /** `observedAt`은 판정 창·회차 창·7일 실패 수를 세는 기준 시각이다. 응답의 관측 시각과 같은 값을 넣는다. */
  readBoard(observedAt: Temporal.Instant): Promise<CollectionBoardRecord>;
  /** 그런 수집 소스 행이 없으면 null이다. */
  readSource(collectionSourceId: bigint, observedAt: Temporal.Instant): Promise<CollectionSourceDetailRecord | null>;
}
