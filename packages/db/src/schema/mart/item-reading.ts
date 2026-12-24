/**
 * @module 책임: eaT 품목 칸이 비었거나 옛 낱말인 공고에서 낱말 표로 읽어 낸 품목을 스냅샷·회차 요약 build마다 소유한다.
 *
 * eaT가 준 품목 다리표(`open_auction_snapshot_item`·`org_round_summary_item`)와 다른 표에 두는 까닭은 둘의 성격이 달라서다.
 * 다리표는 eaT의 관측이고 여기는 우리가 글에서 읽은 해석이다. 한 표에 두면 자리 배정과 K2가 짐작한 품목을 eaT 품목으로
 * 읽는다(AGENTS 3, ADR 0138 결정 1). 화면은 이 표의 품목을 쓸 때 출처를 함께 보인다.
 *
 * 어느 낱말 표로 읽었는지는 build마다 한 줄(`build_item_words`)이 말한다. 한 build는 한 표로만 읽으므로 품목 줄마다 되풀이하지 않는다(AGENTS 7).
 */
import { bigint, check, foreignKey, index, primaryKey, text, varchar } from "drizzle-orm/pg-core";
import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { codeValue } from "../core/codes.js";
import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";
import { openAuctionSnapshot } from "./open-auction-snapshot.js";
import { orgRoundSummary } from "./round-summary.js";

/**
 * 품목을 읽은 칸이다. `item-field`는 품목 칸에 남은 옛 낱말(`축산물`, #390), `title`은 공고 제목이다.
 */
export const ITEM_READING_SOURCES = ["item-field", "title"] as const;

/** `named`는 글이 그 품목을 말한 것이고 `possible`은 묶음 이름이라 섞일 수 있는 것이다(`축산물`의 가금류). */
export const ITEM_READING_CERTAINTIES = ["named", "possible"] as const;

const readingColumns = () => ({
  itemCodeValueId: bigint("item_code_value_id", { mode: "bigint" })
    .notNull()
    .references(() => codeValue.codeValueId),
  source: varchar("source", { length: 16, enum: ITEM_READING_SOURCES }).notNull(),
  certainty: varchar("certainty", { length: 8, enum: ITEM_READING_CERTAINTIES }).notNull(),
  // 원문에서 품목으로 읽은 글자 그대로다. 화면이 "제목의 `축산물`에서 읽음"이라고 말할 근거다.
  word: text("word").notNull(),
});

const inValues = (column: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`;

/**
 * 이 build의 공고 글을 읽은 낱말 표다. 줄이 없으면 글을 아직 읽지 않은 build다 — 읽기가 배포되기 전에 만든 build가 그렇다. 품목 줄이 없는 공고만 보면
 * "글이 품목을 말하지 않았다"와 "아직 읽지 않았다"를 나눌 수 없어, 화면이 뒤의 것을 품목 미상이라고 말하게 된다(ADR 0138 결정 11).
 */
export const martBuildItemWords = martSchema.table("build_item_words", {
  buildId: bigint("build_id", { mode: "bigint" })
    .primaryKey()
    .references(() => martBuild.buildId),
  wordsVersion: varchar("words_version", { length: 32 }).notNull(),
});

/** 열린 공고 스냅샷 한 줄에서 읽어 낸 품목이다. 스냅샷 줄이 회수되면 함께 지워진다. */
export const openAuctionSnapshotItemReading = martSchema.table(
  "open_auction_snapshot_item_reading",
  {
    openAuctionSnapshotId: bigint("open_auction_snapshot_id", { mode: "bigint" })
      .notNull()
      .references(() => openAuctionSnapshot.openAuctionSnapshotId, { onDelete: "cascade" }),
    ...readingColumns(),
  },
  (table) => [
    primaryKey({ columns: [table.openAuctionSnapshotId, table.itemCodeValueId] }),
    // 품목 칩은 품목에서 스냅샷으로 거꾸로 센다. eaT 품목 다리표와 같은 방향이다.
    index("open_auction_snapshot_item_reading_code_idx").on(table.itemCodeValueId, table.openAuctionSnapshotId),
    check("open_auction_snapshot_item_reading_source_allowed", inValues(table.source, ITEM_READING_SOURCES)),
    check("open_auction_snapshot_item_reading_certainty_allowed", inValues(table.certainty, ITEM_READING_CERTAINTIES)),
  ],
);

/** 회차 요약 한 줄에서 읽어 낸 품목이다. 요약 줄의 grain이 `(build_id, auction_attempt_id)`라 그 둘로 매달린다. */
export const orgRoundSummaryItemReading = martSchema.table(
  "org_round_summary_item_reading",
  {
    buildId: bigint("build_id", { mode: "bigint" }).notNull(),
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    ...readingColumns(),
  },
  (table) => [
    primaryKey({ columns: [table.buildId, table.auctionAttemptId, table.itemCodeValueId] }),
    foreignKey({
      name: "org_round_summary_item_reading_summary_fkey",
      columns: [table.buildId, table.auctionAttemptId],
      foreignColumns: [orgRoundSummary.buildId, orgRoundSummary.auctionAttemptId],
    }).onDelete("cascade"),
    // 품목 거르기는 품목에서 회차로 거꾸로 찾는다. eaT 품목 다리표와 같은 방향이다.
    index("org_round_summary_item_reading_build_code_idx")
      .on(table.buildId, table.itemCodeValueId, table.auctionAttemptId),
    check("org_round_summary_item_reading_source_allowed", inValues(table.source, ITEM_READING_SOURCES)),
    check("org_round_summary_item_reading_certainty_allowed", inValues(table.certainty, ITEM_READING_CERTAINTIES)),
  ],
);
