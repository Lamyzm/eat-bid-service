/**
 * @module 책임: 개찰 달을 기준으로 배운 학습 맞춤 모형 한 벌(`mart.learned_pick_model`)의 가중치와 학습 메타를 소유한다.
 *
 * 가중치가 bytea 한 덩어리라 이 표의 열들이 "그 바이트를 무엇으로 어떻게 배웠는가"의 전부다. 모형 build는 회수하지
 * 않으므로(ADR 0076 결정 2) 화면 장부가 가리킨 판은 이 표에서 언제든 다시 읽힌다 — 다시 학습해도 같은 바이트가
 * 나오지 않으니 지우면 그 판이 사라진다.
 */
import { sql } from "drizzle-orm";
import { bigint, bytea, char, check, date, index, integer, numeric, varchar } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";

export const learnedPickTrainers = ["operational", "research-freeze"] as const;

/** 가중치 묶음의 형식이다. 지금은 이름→배열 npz 하나뿐이고 읽는 쪽은 numpy다. */
export const learnedPickWeightsFormats = ["npz-v1"] as const;

export const learnedPickModel = martSchema.table(
  "learned_pick_model",
  {
    // build 하나가 모형 한 벌이다. 활성 build는 mart마다 하나라 "지금 쓰는 모형"은 build 상태가 말한다(ADR 0034).
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .primaryKey()
      .references(() => martBuild.buildId),
    // 학습 기간과 기억 창을 정한 기준 개찰 달의 1일이다. 다음 모형이 나오기 전까지는 그다음 달에 개찰하는 공고도 이 모형으로 계산한다(ADR 0148 결정 2). 달을 날짜 열로 두는 것은 `win_rate_distribution_monthly.month_kst`와 같다.
    awardMonthKst: date("award_month_kst").notNull(),
    weights: bytea("weights").notNull(),
    /**
     * 바이트의 뜻을 원시값에 숨기지 않는다(AGENTS 15). 읽는 쪽이 `np.load`로 이름→배열을 꺼내므로, 형식이 바뀌면
     * 같은 bytea가 다른 것을 뜻하게 된다. 학습이 torch로 돌아도 저장은 언제나 이 형식이다 — 추론이 numpy다.
     */
    weightsFormat: varchar("weights_format", { length: 16, enum: learnedPickWeightsFormats }).notNull(),
    // 저장한 `weights` 바이트의 sha256이다. 이 행에서 다시 셀 수 있는 값이라 장부의 판으로 쓸 수 있다.
    modelSha256: char("model_sha256", { length: 64 }).notNull(),
    /**
     * 이 가중치를 누가 배웠는가다. 운영 학습(`operational`)이 기본이고, 연구 PC에서 동결한 모형을 올려 쓴 달은
     * `research-freeze`다(2026-12 한시 보완, ADR 0076). 학습 주체를 적지 않으면 "운영이 배운 모형"과 "사람이 넣은
     * 모형"이 같은 모양으로 앉아 대조할 길이 사라진다.
     */
    trainedBy: varchar("trained_by", { length: 24, enum: learnedPickTrainers }).notNull(),
    // 연구 동결본의 출처 둘이다. 연구 쪽 모형 파일의 sha256과 그 코드 묶음의 해시이며, 운영 학습이면 비어 있다.
    researchFreezeSha256: char("research_freeze_sha256", { length: 64 }),
    researchCodeHash: varchar("research_code_hash", { length: 32 }),
    // 학습 단위 (업체, 달)의 달 범위다. 끝은 개찰 달 M−2이고 검증 달 M−1의 결과가 다 들어온 뒤에 배운다.
    trainFromMonthKst: date("train_from_month_kst").notNull(),
    trainToMonthKst: date("train_to_month_kst").notNull(),
    validationMonthKst: date("validation_month_kst").notNull(),
    // 검증 달에서 B0 대비 기대 낙찰 비율이다. 1보다 작은 모형도 남는다 — 그 달에 B0를 넘는 걸음이 없었다는 사실이다.
    validationB0Ratio: numeric("validation_b0_ratio", { precision: 10, scale: 6 }).notNull(),
    lambdaValue: numeric("lambda_value", { precision: 5, scale: 4 }).notNull(),
    // 검증으로 고른 걸음이다. 연구 기록과 견주는 학습 대조의 두 숫자 중 하나다(ADR 0076 결정 10).
    chosenStep: integer("chosen_step").notNull(),
    trainUnitCount: integer("train_unit_count").notNull(),
    // 학습 재료를 만들 때 읽은 지난 공고 수다. 기록만 하고 멈춤 조건으로 쓰지 않는다(ADR 0076 결정 4).
    pastRoundCount: integer("past_round_count").notNull(),
    // 업체의 기억을 정하는 둘이다. 이 숫자가 바뀌면 같은 가중치라도 다른 값을 내므로 모형과 함께 남긴다.
    memoryWindowMonths: integer("memory_window_months").notNull(),
    memoryMinimumRounds: integer("memory_minimum_rounds").notNull(),
    // 학습에 쓴 torch 판이다. 운영 학습이면 반드시 있고, 연구 동결본은 그 PC의 판을 그대로 적는다.
    torchVersion: varchar("torch_version", { length: 32 }),
    torchSeed: integer("torch_seed").notNull(),
    numpySeed: bigint("numpy_seed", { mode: "bigint" }).notNull(),
  },
  (table) => [
    // 달마다 모형이 쌓이고 지난 달 모형도 남는다. 장부가 가리킨 판을 달로 찾는 길이다.
    index("learned_pick_model_award_month_idx").on(table.awardMonthKst, table.buildId),
    check(
      "learned_pick_model_trainer_allowed",
      sql`${table.trainedBy} in ('operational', 'research-freeze')`,
    ),
    check("learned_pick_model_weights_format_allowed", sql`${table.weightsFormat} in ('npz-v1')`),
    check("learned_pick_model_weights_not_empty", sql`octet_length(${table.weights}) > 0`),
    check("learned_pick_model_sha256_hex", sql`${table.modelSha256} ~ '^[0-9a-f]{64}$'`),
    // 연구 출처 열 둘은 함께 있거나 함께 없다. 하나만 있으면 어느 동결본인지 말하지 못한다.
    check(
      "learned_pick_model_research_origin_complete",
      sql`(${table.trainedBy} = 'research-freeze')
        = (${table.researchFreezeSha256} is not null and ${table.researchCodeHash} is not null)`,
    ),
    check(
      "learned_pick_model_research_sha256_hex",
      sql`${table.researchFreezeSha256} is null or ${table.researchFreezeSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    // 운영이 배운 모형은 torch 판을 안다. 모르는 채 올라오면 학습 대조를 할 수 없다.
    check(
      "learned_pick_model_operational_knows_torch",
      sql`${table.trainedBy} <> 'operational' or ${table.torchVersion} is not null`,
    ),
    // 달 열은 모두 그 달 1일이다. 15일이 들어오면 "개찰 달"이라는 단위가 깨진다.
    check(
      "learned_pick_model_months_are_first_day",
      sql`extract(day from ${table.awardMonthKst}) = 1
        and extract(day from ${table.trainFromMonthKst}) = 1
        and extract(day from ${table.trainToMonthKst}) = 1
        and extract(day from ${table.validationMonthKst}) = 1`,
    ),
    /**
     * 학습 → 검증 → 개찰 순서만 지킨다. ADR이 못 박은 간격(검증 M−1, 학습 끝 M−2)을 체크로 굳히지 않는 이유는
     * 다시 학습하거나 밀린 달을 메울 때 간격이 달라질 수 있어서다. 간격 자체는 실행 인자가 정한다(ADR 0076 결정 4).
     */
    check(
      "learned_pick_model_month_order",
      sql`${table.trainFromMonthKst} <= ${table.trainToMonthKst}
        and ${table.trainToMonthKst} < ${table.validationMonthKst}
        and ${table.validationMonthKst} < ${table.awardMonthKst}`,
    ),
    check(
      "learned_pick_model_counts_positive",
      sql`${table.trainUnitCount} > 0 and ${table.pastRoundCount} > 0
        and ${table.memoryWindowMonths} > 0 and ${table.memoryMinimumRounds} > 0`,
    ),
    check("learned_pick_model_chosen_step_positive", sql`${table.chosenStep} > 0`),
    check("learned_pick_model_validation_ratio_positive", sql`${table.validationB0Ratio} > 0`),
    check("learned_pick_model_lambda_nonnegative", sql`${table.lambdaValue} >= 0`),
  ],
);
