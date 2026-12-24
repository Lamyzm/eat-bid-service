/**
 * @module 책임: core schema에서 복수예정가격 추첨 후보(번호·배율·금액·뽑힘 표시) table을 소유한다.
 *
 * 명단·낙찰과 파일을 나눈 이유는 후보가 업체의 행위가 아니라 공고 한 건의 추첨 재료라서 함께 바뀌지 않기 때문이다.
 */
import { bigint, char, check, foreignKey, numeric, text } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { rawObservation } from "../ingest/evidence.js";
import { coreSchema } from "../namespaces.js";
import { auctionRevision } from "./procurement.js";

/**
 * 개정본 하나에서 관측한 추첨 후보 전부를 한 줄로 묶는다(ADR 0134 결정 1). 배열 넷은 같은 자리끼리 후보 하나다.
 *
 * 후보마다 한 줄로 나누지 않은 이유: 후보는 늘 한 개정본의 것을 모두 함께 쓰고 함께 읽으며, 나누면 표가 두 배를 넘는다.
 *
 * 줄이 없으면 "이 개정본에서 관측한 추첨이 없다"이다. 빈 배열 줄을 만들지 않는 이유는 `award_decision`과 같다 —
 * 관측이 없다는 사실이 두 가지 모양을 갖지 않게 한다. 이 표가 생기기 전에 공개한 개정본은 예외다. 공고마다 가장 새 것만 옮기므로
 * 그보다 옛 개정본은 추첨을 관측했어도 줄이 없다(ADR 0134 결정 2).
 */
export const reservePriceDraw = coreSchema.table(
  "reserve_price_draw",
  {
    auctionRevisionId: bigint("auction_revision_id", { mode: "bigint" }).primaryKey(),
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    // 순번은 `bid_submission.draw_numbers`가 가리키는 원천 코드다. 정수로 바꾸면 두 값의 꼴이 갈린다.
    candidateSequences: text("candidate_sequences").array().notNull(),
    // 기초금액 대비 배율(ratio)이다. 정규화 계약이 소수 여섯째 자리로 고정한다.
    candidateRatios: numeric("candidate_ratios", { precision: 7, scale: 6 }).array().notNull(),
    candidateAmounts: numeric("candidate_amounts", { precision: 18, scale: 2 }).array().notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    // 원천 `CHC_YN`의 코드값 id다. 배열에는 FK를 걸 수 없어 투영과 옮기기가 같은 트랜잭션에서 찾은 id만 쓴다.
    // boolean으로 옮기지 않는 이유는 원천이 셋째 값을 보낸 날 그 관측을 잃기 때문이다(AGENTS 3).
    selectionCodeValueIds: bigint("selection_code_value_ids", { mode: "bigint" }).array().notNull(),
    observationId: bigint("observation_id", { mode: "bigint" })
      .notNull()
      .references(() => rawObservation.observationId),
  },
  (table) => [
    foreignKey({
      name: "reserve_price_draw_auction_revision_fkey",
      columns: [table.auctionRevisionId, table.auctionAttemptId],
      foreignColumns: [auctionRevision.auctionRevisionId, auctionRevision.auctionAttemptId],
    }),
    // 길이가 어긋나면 어느 번호의 금액인지 알 수 없다. `cardinality`는 빈 배열에서 null이 아니라 0을 준다.
    check(
      "reserve_price_draw_candidates_aligned",
      sql`cardinality(${table.candidateSequences}) >= 1
        and cardinality(${table.candidateRatios}) = cardinality(${table.candidateSequences})
        and cardinality(${table.candidateAmounts}) = cardinality(${table.candidateSequences})
        and cardinality(${table.selectionCodeValueIds}) = cardinality(${table.candidateSequences})`,
    ),
    // 열의 not null은 배열 자체만 본다. 코드값을 찾지 못한 자리가 null로 앉으면 "뽑히지 않음"과 구별할 수 없다.
    check(
      "reserve_price_draw_candidates_present",
      sql`array_position(${table.candidateSequences}, null) is null
        and array_position(${table.candidateRatios}, null) is null
        and array_position(${table.candidateAmounts}, null) is null
        and array_position(${table.selectionCodeValueIds}, null) is null`,
    ),
  ],
);
