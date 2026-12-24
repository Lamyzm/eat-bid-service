import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";
import { martBuildItemWords, openAuctionSnapshotItemReading, orgRoundSummaryItemReading } from "./item-reading";
import {
  checkNames,
  columnNames,
  columnNullability,
  foreignKeyColumnSets,
  indexNames,
  migrationSql,
} from "./table-config.fixture";

const itemReadingMigration = "20261224010248_item_reading";
const readingColumns = ["item_code_value_id", "source", "certainty", "word"];

describe("읽어 낸 품목 표 스키마", () => {
  test("eaT 품목 다리표와 다른 표에 두고 공고마다 품목 하나가 한 줄이다", () => {
    expect(getTableConfig(openAuctionSnapshotItemReading).name).toBe("open_auction_snapshot_item_reading");
    expect(getTableConfig(orgRoundSummaryItemReading).name).toBe("org_round_summary_item_reading");
    expect(getTableConfig(openAuctionSnapshotItemReading).primaryKeys[0]?.columns.map((column) => column.name))
      .toEqual(["open_auction_snapshot_id", "item_code_value_id"]);
    expect(getTableConfig(orgRoundSummaryItemReading).primaryKeys[0]?.columns.map((column) => column.name))
      .toEqual(["build_id", "auction_attempt_id", "item_code_value_id"]);
  });

  test("출처·확실성·읽은 낱말이 없는 줄은 저장하지 못한다", () => {
    for (const table of [openAuctionSnapshotItemReading, orgRoundSummaryItemReading]) {
      expect(columnNames(table)).toEqual(expect.arrayContaining(readingColumns));
      expect(Object.values(columnNullability(table)).every(Boolean)).toBe(true);
    }
    expect(checkNames(openAuctionSnapshotItemReading)).toEqual([
      "open_auction_snapshot_item_reading_source_allowed",
      "open_auction_snapshot_item_reading_certainty_allowed",
    ]);
    expect(checkNames(orgRoundSummaryItemReading)).toEqual([
      "org_round_summary_item_reading_source_allowed",
      "org_round_summary_item_reading_certainty_allowed",
    ]);
  });

  test("스냅샷과 회차 요약이 회수되면 읽어 낸 품목도 함께 지워진다", () => {
    const sql = migrationSql(itemReadingMigration);

    expect(foreignKeyColumnSets(openAuctionSnapshotItemReading))
      .toContainEqual({ columns: ["open_auction_snapshot_id"], foreignTable: "open_auction_snapshot" });
    expect(foreignKeyColumnSets(orgRoundSummaryItemReading))
      .toContainEqual({ columns: ["build_id", "auction_attempt_id"], foreignTable: "org_round_summary" });
    expect(sql.match(/ON DELETE CASCADE/g)).toHaveLength(2);
  });

  test("어느 낱말 표로 읽었는지는 build마다 한 줄이고, 짓는 중인 build에만 쓴다", () => {
    expect(getTableConfig(martBuildItemWords).name).toBe("build_item_words");
    expect(columnNames(martBuildItemWords)).toEqual(["build_id", "words_version"]);
    expect(Object.values(columnNullability(martBuildItemWords)).every(Boolean)).toBe(true);
    expect(foreignKeyColumnSets(martBuildItemWords)).toEqual([{ columns: ["build_id"], foreignTable: "build" }]);
    // 줄 하나가 "이 build는 글을 읽었다"는 주장이라, 봉인된 build에 나중에 넣으면 읽지 않은 build가 읽은 것이 된다.
    expect(migrationSql(itemReadingMigration)).toContain(`CREATE TRIGGER "build_item_words_build_is_building"`);
  });

  test("품목에서 공고로 거꾸로 찾는 색인을 갖는다", () => {
    expect(indexNames(openAuctionSnapshotItemReading)).toEqual(["open_auction_snapshot_item_reading_code_idx"]);
    expect(indexNames(orgRoundSummaryItemReading)).toEqual(["org_round_summary_item_reading_build_code_idx"]);
  });
});
