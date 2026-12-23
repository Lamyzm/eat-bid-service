// docker PostgreSQL이 필요한 통합 테스트이며 `organization-attempts.fixture.ts`의 build 501을 쓴다. 재공고는 원본 사슬(`supersedes_attempt_id`)을
// 같은 기관 안에서만 잇고 격리된 회차를 빼는지 — 그 두 거름이 빠지면 다른 학교의 회차가 재공고로 붙는다 — 를 실제 질의로 본다.
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";

import type { AuctionReadDatabase } from "../../infrastructure/drizzle/drizzle-auction-reader";
import { DrizzleAuctionRebidReader } from "../infrastructure/drizzle/drizzle-auction-rebid-reader";
import { withSeededDatabase } from "../../../../../fixtures/organization-attempts.fixture";

/**
 * 102(기관 41)를 두 회차가 앞 회차로 적는다. 105는 같은 기관이고 104는 다른 기관(43)이다 — 104가 먼저 공고했으므로 기관 거름이 빠지면 104가
 * 붙는다. 101(기관 41)을 적은 106은 격리된 회차라 화면 조회가 읽지 않는다.
 */
const rebidSeed = `
  update core.auction_revision set display_bid_no = '20260906-R1' where auction_revision_id = 214;
  update mart.org_round_summary set supersedes_attempt_id = 102 where build_id = 501 and auction_attempt_id in (104, 105);
  update mart.org_round_summary
     set supersedes_attempt_id = 101, quarantine_reason = 'opening-gap-over-45-days'
   where build_id = 501 and auction_attempt_id = 106;
`;

test("재공고는 같은 기관에서 이 회차를 앞 회차로 적은 격리되지 않은 회차이고, 없으면 null이다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAuctionRebidReader(drizzle({ client }) as unknown as AuctionReadDatabase);
    expect(await reader.findRebid(102n)).toEqual({ auctionAttemptId: 105n, displayBidNo: "20260906-R1" });
    expect(await reader.findRebid(101n)).toBeNull();
    // 요약에 없는 회차는 사슬을 모른다.
    expect(await reader.findRebid(999n)).toBeNull();
  }, async (client) => {
    await client.unsafe(rebidSeed);
  });
}, 180_000);
