/**
 * @module 책임: 수집 소스·모드마다 "정상이면 어떠해야 하나"(주기·최소 건수·신선도 기준·판정 창)를 `ingest.collection_source`로 소유한다.
 *
 * 왜 표인가: 이 기대값을 읽는 쪽이 둘이다 — 감시 평가기(Python, `monitoring/expectations.py`)와 운영자 관제 화면(서버).
 * 코드에 두면 둘 중 하나가 규칙을 복사하고, 복사본은 언젠가 어긋난다. 관제 도구가 수집 기록 밖에서 따로 모은 숫자로
 * 실제와 따로 놀다 버려진 경험이 방법론 §4-1의 출발점이다(원칙 1·2). 표 하나를 둘이 같이 읽는다(#551).
 *
 * 왜 실행 기록(`ingest.run`)과 나누는가: run은 관측(무슨 일이 있었나), 이 표는 판정 기준(무슨 일이 있어야 하나)이다.
 * 기준이 바뀌어도 관측은 그대로이고, 기준은 `rule_version`과 근거 문장을 함께 들고 다닌다 — 어떤 숫자로 경보를
 * 냈는지 나중에 재현할 수 있어야 한다(AGENTS 규칙 7).
 *
 * 왜 분 단위 정수인가: interval은 서버(TS)로 넘어가면 문자열이 되어 단위가 숨는다(AGENTS 규칙 15). 열 이름이 단위를 말한다.
 */
import { sql } from "drizzle-orm";
import { boolean, check, integer, smallint, text, unique, varchar } from "drizzle-orm/pg-core";
import { ingestSchema } from "../namespaces.js";

export const ingestCollectionSource = ingestSchema.table(
  "collection_source",
  {
    collectionSourceId: smallint("collection_source_id").primaryKey().generatedAlwaysAsIdentity(),
    // 원천 시스템과 실행 모드. mode는 `ingest.run.mode`와 같은 값이다 — run 쪽이 varchar라 FK 대신 같은 값으로 잇는다.
    source: varchar("source", { length: 32 }).notNull(),
    mode: varchar("mode", { length: 32 }).notNull(),
    // 예약 주기. 관제 화면의 "경과÷주기" 색과 회차 이력 읽기의 기준이다. 정시 수집 둘은 매일 24시간 돈다(ADR 0133).
    expectedIntervalMinutes: integer("expected_interval_minutes").notNull(),
    // 방법론 R1(0건 성공). 마지막 발행 회차의 건수가 이보다 작으면 연다. 0이면 0건이 정상인 모드라 보지 않는다
    // (바뀐 공고만 가져오는 poll-open·poll-results).
    minItems: integer("min_items").notNull().default(0),
    // 방법론 R6(신선도). 공고가 실제로 나온 마지막 회차가 이만큼 지났으면 연다. NULL이면 신선도로 판정하지 않는다
    // (0건이 흔한 모드, 사람이 띄울 때만 도는 모드).
    productiveStaleAfterMinutes: integer("productive_stale_after_minutes"),
    // 그 사이 빈 발행 회차가 이만큼 돌았을 때만 연다. 회차 자체가 없는 공백은 시작 시각을 보는 다른 기대의 몫이라,
    // 같은 사고로 두 기대가 겹쳐 울리지 않게 한다. 0이면 회차 수를 보지 않는다.
    productiveStaleMinRuns: smallint("productive_stale_min_runs").notNull().default(0),
    // 판정 창(서울 시각). 이 창 밖에서는 신선도를 판정하지 않는다 — 회차는 돌아도 0건이 정상인 시간대(밤·주말)다.
    judgeWeekdaysOnly: boolean("judge_weekdays_only").notNull().default(false),
    judgeStartHour: smallint("judge_start_hour"),
    judgeEndHour: smallint("judge_end_hour"),
    // 이 행의 값을 정한 판정 규칙의 버전과 근거(실측 기간·표본). 값을 바꾸면 둘 다 바꾼다.
    ruleVersion: varchar("rule_version", { length: 32 }).notNull(),
    evidence: text("evidence").notNull(),
  },
  (table) => [
    unique("ingest_collection_source_source_mode_key").on(table.source, table.mode),
    check("ingest_collection_source_interval_positive", sql`${table.expectedIntervalMinutes} > 0`),
    check("ingest_collection_source_min_items_nonnegative", sql`${table.minItems} >= 0`),
    check(
      "ingest_collection_source_stale_after_positive",
      sql`${table.productiveStaleAfterMinutes} is null or ${table.productiveStaleAfterMinutes} > 0`,
    ),
    check("ingest_collection_source_stale_min_runs_nonnegative", sql`${table.productiveStaleMinRuns} >= 0`),
    check(
      "ingest_collection_source_judge_window",
      sql`(${table.judgeStartHour} is null and ${table.judgeEndHour} is null) or (
        ${table.judgeStartHour} between 0 and 23
        and ${table.judgeEndHour} between ${table.judgeStartHour} and 23
      )`,
    ),
    check("ingest_collection_source_evidence_present", sql`length(btrim(${table.evidence})) > 0`),
  ],
);
