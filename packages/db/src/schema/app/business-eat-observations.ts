/**
 * @module 책임: 브라우저 확장이 사용자 본인 eaT 세션에서 읽은 공고 하나의 eaT 판정과 eaT가 가진 그 업체의 입찰금액을 등록 사업장의
 * 관측으로 소유한다(ADR 0078 결정 7, #272).
 *
 * eaT는 로그인한 업체 세션에만 이 둘을 준다. 사용자 맥락에서 얻은 관측이라 `app`에 두고, 공개 개찰 명단에서 온 제출 사실
 * (`core.bid_submission`)과 합치지 않는다 — 출처·시점·검증이 다른 두 관측을 한 표에 두면 어느 쪽이 권위인지 행마다 갈린다.
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, check, foreignKey, index, integer, numeric, text, timestamp, unique } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { registeredBusiness } from "./registered-businesses.js";
import { workspace } from "./workspaces.js";

export const businessEatObservation = appSchema.table(
  "business_eat_observation",
  {
    businessEatObservationId: bigint("business_eat_observation_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity()
      .primaryKey(),
    // 등록이 속한 워크스페이스다. 등록에서 파생되지만 워크스페이스 범위 조회가 등록 표를 거치지 않게 함께 둔다.
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    registeredBusinessId: bigint("registered_business_id", { mode: "bigint" }).notNull(),
    // `core.auction_attempt`의 번호지만 FK를 걸지 않는다. 화면 장부와 같은 이유다(ADR 0068) — FK 마이그레이션이 백필 투영의
    // 쓰기 잠금과 부딪혀 배포를 막고, 공고 행은 지우지 않아 끊긴 번호가 생기지 않는다. 공고는 남기는 서버가 열린 공고에서 찾는다.
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    // eaT `BID_ABLE_YN`이다. Y·N이 아닌 글자는 확장이 보내지 않는다(모름은 관측이 아니다).
    bidAble: boolean("bid_able").notNull(),
    // eaT `BID_LIMIT_RES` 글 그대로다. 우리 범주로 접지 않는다 — 문구의 정의는 eaT가 소유한다.
    bidLimitReason: text("bid_limit_reason"),
    // eaT `ds_eftInfo.EFT_ALL_AMT`, 곧 eaT가 그 업체의 투찰로 가진 입찰금액(KRW)이다. 아직 안 넣었으면 null이다. 칸에 치는 중인
    // 제출 전 값은 담지 않는다.
    submittedAmount: numeric("submitted_amount", { precision: 18, scale: 2 }),
    // 시각은 모두 Server 시계다. 사용자 PC 시계는 믿지 않는다.
    firstObservedAt: timestamp("first_observed_at", { withTimezone: true }).notNull(),
    lastObservedAt: timestamp("last_observed_at", { withTimezone: true }).notNull(),
    observedCount: integer("observed_count").notNull().default(1),
  },
  (table) => [
    // 이름이 길어 drizzle-kit이 해시 이름을 붙이므로 고정한다.
    foreignKey({
      name: "business_eat_observation_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "business_eat_observation_registered_business_fkey",
      columns: [table.registeredBusinessId],
      foreignColumns: [registeredBusiness.registeredBusinessId],
    }),
    // 같은 공고를 여러 번 열어도 같은 내용이면 한 줄이다(#272 인수 기준). 판정·사유·금액이 바뀌면 새 줄이라 넣기 전과
    // 넣은 뒤가 각자 남는다. 마감한 공고는 Server가 열린 공고에서 찾지 못해 남기지 않는다.
    unique("business_eat_observation_content_key")
      .on(
        table.registeredBusinessId,
        table.auctionAttemptId,
        table.bidAble,
        table.bidLimitReason,
        table.submittedAmount,
      )
      .nullsNotDistinct(),
    index("business_eat_observation_attempt_idx").on(table.auctionAttemptId),
    index("business_eat_observation_workspace_observed_idx").on(table.workspaceId, table.lastObservedAt),
    // 넣을 수 있다는 판정에는 사유가 없다. 계약이 같은 규칙을 지키지만 다른 쓰기 경로가 생겨도 표가 막는다.
    check("business_eat_observation_reason_only_when_unable", sql`${table.bidAble} = false or ${table.bidLimitReason} is null`),
    check("business_eat_observation_amount_nonnegative", sql`${table.submittedAmount} is null or ${table.submittedAmount} >= 0`),
    check("business_eat_observation_observed_order", sql`${table.firstObservedAt} <= ${table.lastObservedAt}`),
    check("business_eat_observation_count_positive", sql`${table.observedCount} >= 1`),
  ],
);
