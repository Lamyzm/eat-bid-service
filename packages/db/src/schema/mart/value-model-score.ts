/**
 * @module 책임: 확인 대상 업체마다 달 × 모델 버전의 재생 성적(`mart.value_model_score`)과 build가 담은 확인 대상마다의 계산 기록
 * (`mart.value_model_score_target`)을 소유한다.
 *
 * 성적은 core에서 다시 만들 수 있는 파생물이다(ADR 0090 결정 6). 재생은 "다른 업체 투찰을 그대로 두고 그 업체 자리에 모델 값을 넣어 본
 * 과거"이고, 같은 줄에 같은 공고들에서 업체가 실제로 낸 값의 같은 숫자를 둔다 — 견줄 기준이 같은 공고 집합이어야 차이가 뜻을 갖는다.
 *
 * 새 build는 앞 활성 build의 다른 확인 대상 줄을 그대로 옮기고 이번 대상 줄만 새로 계산한다(결정 8). 그래서 줄마다 그 줄을 실제로
 * 계산한 build와 그 입력 발행·계산 버전·계산 시각을 따로 든다 — build 원장의 계보는 "이 묶음을 언제 공개했나"이지 옮겨 온 줄이 무엇을
 * 읽었는지가 아니다(AGENTS 7). 계산한 build 번호에 FK를 걸지 않는 까닭은 물린 build가 회수돼도 옮겨 온 줄의 계보 글은 남아야 해서다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, date, index, integer, numeric, primaryKey, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";

/** 모델 id의 권위는 `packages/contracts`의 `valueModelIds`다(ADR 0090 결정 4). 여기는 DB가 모르는 글을 막는 check만 둔다. */
export const valueModelScoreModelIds = ["b0", "k2"] as const;

/** 숫자의 출처다. 재생과 앞으로 기록한 숫자는 다른 칸이고 합치지 않는다(결정 6). 지금은 재생만 만든다. */
export const valueModelScoreSources = ["replay"] as const;

/**
 * `computed`는 모델 값을 냈다. `below-memory-minimum`은 그 달 기억 공고가 문턱보다 적어 모델이 정의되지 않았고, `no-model`은 그 개찰
 * 달의 모형 build가 없다(K2의 보관 모형을 아직 옮기지 않은 달). 셋째·둘째도 줄로 남기는 까닭은 "값이 없었다"와 "확인 안 했다"를 가르기
 * 위해서다 — 업체 실제 값의 숫자는 어느 경우에도 있다.
 */
export const valueModelScoreOutcomes = ["computed", "below-memory-minimum", "no-model"] as const;

export const valueModelScore = martSchema.table(
  "value_model_score",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    // `app.value_check_target`의 번호다. mart → app FK는 두지 않는다(mart는 언제든 다시 만드는 파생물이다).
    valueCheckTargetId: bigint("value_check_target_id", { mode: "bigint" }).notNull(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    // 개찰 달의 1일(KST)이다.
    awardMonthKst: date("award_month_kst").notNull(),
    modelId: varchar("model_id", { length: 8, enum: valueModelScoreModelIds }).notNull(),
    // B0는 상수표 버전, K2는 값 규칙 버전과 모형 sha256 앞 12자리다(결정 4). 값을 내지 못한 달은 비어 있다.
    modelVersion: varchar("model_version", { length: 48 }),
    source: varchar("source", { length: 16, enum: valueModelScoreSources }).notNull(),
    outcome: varchar("outcome", { length: 24, enum: valueModelScoreOutcomes }).notNull(),
    // 업체가 그 달 실제로 투찰한 하한 90% 공고 수다. 재생은 이 공고들만 계산한다(결정 6).
    auctionCount: integer("auction_count").notNull(),
    // 모델 값의 공고당 낙찰 확률 합(예정가격 분포 위의 기대)과 실제 예정가격으로 다시 굴린 낙찰 수다.
    expectedWins: numeric("expected_wins", { precision: 12, scale: 6 }),
    replayWins: integer("replay_wins"),
    // 같은 둘의 금액(원)이다. 금액이 주 지표다(#465 Q2).
    expectedAmount: numeric("expected_amount", { precision: 20, scale: 2 }),
    replayAmount: numeric("replay_amount", { precision: 20, scale: 2 }),
    // 같은 공고들에서 업체가 실제로 낸 값의 같은 숫자다.
    actualExpectedWins: numeric("actual_expected_wins", { precision: 12, scale: 6 }).notNull(),
    actualReplayWins: integer("actual_replay_wins").notNull(),
    actualExpectedAmount: numeric("actual_expected_amount", { precision: 20, scale: 2 }).notNull(),
    actualReplayAmount: numeric("actual_replay_amount", { precision: 20, scale: 2 }).notNull(),
    // (모델 − 실제) 기대 낙찰의 95% 운 구간이다. 같은 예정가격 추첨 아래 두 값의 낙찰이 함께 움직이는 것을 반영한 분산으로 잰다.
    winsDifferenceLow: numeric("wins_difference_low", { precision: 12, scale: 6 }),
    winsDifferenceHigh: numeric("wins_difference_high", { precision: 12, scale: 6 }),
    amountDifferenceLow: numeric("amount_difference_low", { precision: 20, scale: 2 }),
    amountDifferenceHigh: numeric("amount_difference_high", { precision: 20, scale: 2 }),
    // 이 줄을 실제로 계산한 build와 그 계보다(모듈 설명).
    computedInBuildId: bigint("computed_in_build_id", { mode: "bigint" }).notNull(),
    sourceReleaseId: uuid("source_release_id").notNull(),
    publicationId: uuid("publication_id"),
    calcVersion: varchar("calc_version", { length: 32 }).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      name: "value_model_score_pkey",
      columns: [table.buildId, table.valueCheckTargetId, table.awardMonthKst, table.modelId, table.source],
    }),
    check("value_model_score_model_known", sql`${table.modelId} in ('b0', 'k2')`),
    check("value_model_score_source_known", sql`${table.source} in ('replay')`),
    check(
      "value_model_score_outcome_known",
      sql`${table.outcome} in ('computed', 'below-memory-minimum', 'no-model')`,
    ),
    check("value_model_score_month_first_day", sql`extract(day from ${table.awardMonthKst}) = 1`),
    check("value_model_score_auction_count_nonnegative", sql`${table.auctionCount} >= 0`),
    // 값을 냈으면 모델 숫자와 버전이 다 있고, 못 냈으면 다 비어 있다. 하나만 있으면 무엇과 견줬는지 말하지 못한다.
    check(
      "value_model_score_model_numbers_follow_outcome",
      sql`(${table.outcome} = 'computed') = (
        ${table.modelVersion} is not null and ${table.expectedWins} is not null and ${table.replayWins} is not null
        and ${table.expectedAmount} is not null and ${table.replayAmount} is not null
        and ${table.winsDifferenceLow} is not null and ${table.winsDifferenceHigh} is not null
        and ${table.amountDifferenceLow} is not null and ${table.amountDifferenceHigh} is not null)`,
    ),
    check(
      "value_model_score_intervals_ordered",
      sql`(${table.winsDifferenceLow} is null or ${table.winsDifferenceLow} <= ${table.winsDifferenceHigh})
        and (${table.amountDifferenceLow} is null or ${table.amountDifferenceLow} <= ${table.amountDifferenceHigh})`,
    ),
    check(
      "value_model_score_wins_within_auctions",
      sql`${table.actualReplayWins} between 0 and ${table.auctionCount}
        and (${table.replayWins} is null or ${table.replayWins} between 0 and ${table.auctionCount})`,
    ),
  ],
);

/**
 * build 하나가 담은 확인 대상마다의 계산 기록이다. 이 build에서 새로 계산한 대상은 `computed_in_build_id`가 자기 build이고, 옮겨 온 대상은
 * 앞 build 번호를 그대로 든다. 운영 화면의 상태(대기·계산 중·끝·실패)와 걸린 시간이 이 표와 build 원장에서 나온다.
 */
export const valueModelScoreTarget = martSchema.table(
  "value_model_score_target",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    valueCheckTargetId: bigint("value_check_target_id", { mode: "bigint" }).notNull(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    computedInBuildId: bigint("computed_in_build_id", { mode: "bigint" }).notNull(),
    // 재생한 개찰 달 범위의 첫 달·끝 달 1일이다.
    fromMonthKst: date("from_month_kst").notNull(),
    toMonthKst: date("to_month_kst").notNull(),
    // core를 읽는 데·계산하는 데 걸린 초다. 목표(대기 5분 + 계산 1~8분, 결정 8)와 견주는 운영 숫자다.
    readSeconds: numeric("read_seconds", { precision: 10, scale: 3 }).notNull(),
    computeSeconds: numeric("compute_seconds", { precision: 10, scale: 3 }).notNull(),
    sourceReleaseId: uuid("source_release_id").notNull(),
    publicationId: uuid("publication_id"),
    calcVersion: varchar("calc_version", { length: 32 }).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ name: "value_model_score_target_pkey", columns: [table.buildId, table.valueCheckTargetId] }),
    // 운영 화면이 확인 대상마다 마지막으로 그 대상을 계산하려던 build를 찾는 길이다.
    index("value_model_score_target_target_build_idx").on(table.valueCheckTargetId, table.buildId.desc()),
    check(
      "value_model_score_target_months_first_day",
      sql`extract(day from ${table.fromMonthKst}) = 1 and extract(day from ${table.toMonthKst}) = 1
        and ${table.fromMonthKst} <= ${table.toMonthKst}`,
    ),
    check(
      "value_model_score_target_seconds_nonnegative",
      sql`${table.readSeconds} >= 0 and ${table.computeSeconds} >= 0`,
    ),
  ],
);
