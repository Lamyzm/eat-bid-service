// docker PostgreSQL이 필요한 통합 테스트이며 `organization-attempts.fixture.ts`의 build 501을 쓴다. 공고 하나의 읽기를 열린 공고 스냅샷 줄과 회차 요약
// 줄 중 어디서 읽는지를 실제 질의로 본다. 두 build를 섞으면 목록에 없는 품목이 상세에 나타난다.
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";

import type { AuctionReadDatabase } from "../../infrastructure/drizzle/drizzle-auction-reader";
import { DrizzleAuctionItemReadingReader } from "../infrastructure/drizzle/drizzle-auction-item-reading-reader";
import { withSeededDatabase } from "../../../../../fixtures/organization-attempts.fixture";

/**
 * 101·105는 회차 요약에 읽은 품목이 있다. 105는 열린 공고 스냅샷에도 있는데 거기에는 읽은 품목이 없다. 코드값 7은 육류, 9는 농산물이다(기본 표본).
 *
 * 기본 표본이 build 501을 이미 활성으로 올려 두어, 빌드 중에만 쓸 수 있는 `build_item_words`(봉인 trigger)는 trigger를 끄고 채운다. 601은 빌드 중에 채운다.
 */
const readingSeed = `
  insert into mart.org_round_summary_item_reading
    (build_id, auction_attempt_id, item_code_value_id, source, certainty, word)
  values (501, 101, 9, 'title', 'named', '농산물'),
         (501, 101, 7, 'title', 'named', '육류'),
         (501, 105, 9, 'title', 'named', '농산물');
  set session_replication_role = replica;
  insert into mart.build_item_words (build_id, words_version) values (501, 'item-words-1');
  set session_replication_role = origin;
  insert into mart.build
    (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (601, 'open_auction_snapshot', '00000000-0000-0000-0000-000000000141', 'mart-r1', '${"a".repeat(40)}',
    'eat:auction-location-sigungu', 'building', '2026-09-06T00:00:00Z', '2026-09-06T00:05:00Z');
  insert into mart.open_auction_snapshot (build_id, auction_attempt_id, observed_at, observation_id, organization_id, bid_count, currency)
  values (601, 105, '2026-09-06T00:30:00Z', 203, 41, 0, 'KRW');
  insert into mart.build_item_words (build_id, words_version) values (601, 'item-words-1');
  update mart.build set status = 'verified', computed_at = '2026-09-06T00:10:00Z', row_count = 1 where build_id = 601;
  update mart.build set status = 'active', activated_at = '2026-09-06T00:11:00Z' where build_id = 601;
`;

test("공고 하나의 읽어 낸 품목은 열린 공고 줄이 있으면 그 줄만, 없으면 회차 요약에서 읽는다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAuctionItemReadingReader(drizzle({ client }) as unknown as AuctionReadDatabase);
    expect(await reader.findItemReading(101n)).toEqual({
      state: "read",
      source: "title",
      wordsVersion: "item-words-1",
      items: [{ item: "육류", certainty: "named", word: "육류" }, { item: "농산물", certainty: "named", word: "농산물" }],
    });
    const none = { state: "none", wordsVersion: "item-words-1" } as const;
    // 열린 공고 줄이 품목이 없다고 말하면 회차 요약의 읽기로 메우지 않는다.
    expect(await reader.findItemReading(105n)).toEqual(none);
    // eaT가 품목을 준 회차는 더한 품목이 없고, 어느 build에도 없는 회차는 읽은 적이 없다.
    expect(await reader.findItemReading(103n)).toEqual(none);
    expect(await reader.findItemReading(999n)).toEqual({ state: "not-read" });
  }, async (client) => {
    await client.unsafe(readingSeed);
  });
}, 180_000);

test("글을 읽지 않은 build에만 있는 공고는 품목 없음이 아니라 읽지 않음으로 답한다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAuctionItemReadingReader(drizzle({ client }) as unknown as AuctionReadDatabase);
    expect(await reader.findItemReading(101n)).toEqual({ state: "not-read" });
  });
}, 180_000);
