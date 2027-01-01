// docker PostgreSQL이 필요한 통합 테스트다. 자리 판정의 규칙은 순수 시험이 보고, 여기서는 배포되는 api 권한으로 읽은 자리와 공고 지역이 그 규칙에 맞게 들어오는지를
// 본다. 지금 자리, 뺀 자리, 지역 코드가 없는 공고, 지역이 정정된 공고, 점검 계정이 그것이다.
import { describe, expect, test } from "bun:test";
import { fixedClock } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import type { TestSql } from "../../../../../../fixtures/disposable-database.fixture";
import { NOTICE_IDS, revisionOf, rewrite, ticketDatabase } from "../../../../../../fixtures/ticket-database.fixture";
import { TICKET_NOW } from "../../../../../../fixtures/ticket-values.fixture";
import { CheckAuctionAmountAccess, type AuctionAmountAccess } from "../../../application/auction-amount-access";
import { DrizzleAccountPassStore } from "../../../infrastructure/drizzle/drizzle-account-pass-store";
import { FindSeatAreaScope } from "../application/find-seat-area-scope";
import { DrizzleNoticeSeatReader } from "../infrastructure/drizzle/drizzle-notice-seat-reader";

const { withDatabase, expectOwnedContainersCleanedUp } = ticketDatabase;
const [HERE, ELSEWHERE, WHOLE_PROVINCE, NO_AREA, CORRECTED] = NOTICE_IDS as readonly bigint[] as [bigint, bigint, bigint, bigint, bigint];
/** 자료의 참가제한지역 코드 id다. 411이 계정 셋이 든 자리이고 412는 이웃 시다. 413은 같은 도의 `전체` 코드를 더한 것이다. */
const [SEAT_AREA, NEIGHBOUR_AREA, PROVINCE] = [411n, 412n, 413n];

const answer = (access: AuctionAmountAccess | undefined) => access?.kind === "withheld" ? access.reason : access?.kind;

function reading(api: TestSql) {
  const database = drizzle({ client: api });
  const seats = new DrizzleNoticeSeatReader(database);
  const access = new CheckAuctionAmountAccess(new DrizzleAccountPassStore(database as never), seats, fixedClock(TICKET_NOW));
  const scope = new FindSeatAreaScope(seats);
  return {
    accessOf: async (workspaceId: bigint) => {
      const ids = [HERE, ELSEWHERE, WHOLE_PROVINCE, NO_AREA, CORRECTED, 999_999n];
      const found = await access.forWorkspace({ workspaceId, auctionAttemptIds: ids });
      return ids.map((id) => answer(found.get(id)));
    },
    scopeOf: async (workspaceId: bigint) => [...await scope.forWorkspace(workspaceId) ?? ["좁히지 않음"]].map(String).sort(),
  };
}

const areas = (owner: TestSql) => rewrite(owner, `
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values (${PROVINCE}, 3, '15000');
  update core.auction_revision_code_value set code_value_id = ${NEIGHBOUR_AREA} where auction_revision_id = ${revisionOf(ELSEWHERE)} and role = 'eligibility_area';
  update core.auction_revision_code_value set code_value_id = ${PROVINCE} where auction_revision_id = ${revisionOf(WHOLE_PROVINCE)} and role = 'eligibility_area';
  delete from core.auction_revision_code_value where auction_revision_id = ${revisionOf(NO_AREA)} and role = 'eligibility_area';
  insert into core.auction_revision (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, source_status, title, announced_at,
      deadline_at, base_amount, floor_rate, currency, lineage_observed, posted_at) overriding system value
    select 5000 + auction_attempt_id, auction_attempt_id, 5000 + auction_attempt_id, 5000 + auction_attempt_id, repeat('e', 64), source_status, title, announced_at,
           deadline_at, base_amount, floor_rate, currency, lineage_observed, posted_at
      from core.auction_revision where auction_revision_id = ${revisionOf(CORRECTED)};
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role) values (${5_000n + CORRECTED}, ${NEIGHBOUR_AREA}, 'eligibility_area')`);

describe("계정 자리와 공고 지역의 PostgreSQL 경계", () => {
  test("지금 든 자리의 공고에만 값을 주고, 뺀 자리·이용권 없음·점검 계정·지역을 모르는 공고를 가른다", async () => {
    await withDatabase(async ({ api, owner }) => {
      await areas(owner);
      const { accessOf, scopeOf } = reading(api);
      // 도 전체 공고는 그 도의 자리에도 열린다. 지역이 정정된 공고는 마지막 지역으로 본다.
      expect(await accessOf(1n)).toEqual(["granted", "out-of-seat", "granted", "out-of-seat", "out-of-seat", "out-of-seat"]);
      expect(await scopeOf(1n)).toEqual([SEAT_AREA, PROVINCE].map(String));

      // 이웃 시의 자리를 더하면 두 지역이 다 열린다. 같은 지역에 품목 줄이 여럿이어도 답은 같다.
      await rewrite(owner, `
        insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values (1403, 756, '김치');
        insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id) values
          (1, ${NEIGHBOUR_AREA}, 1402, '2026-12-01T00:00:00Z', 1), (1, ${NEIGHBOUR_AREA}, 1403, '2026-12-01T00:00:00Z', 1)`);
      expect(await accessOf(1n)).toEqual(["granted", "granted", "granted", "out-of-seat", "granted", "out-of-seat"]);
      expect(await scopeOf(1n)).toEqual([SEAT_AREA, NEIGHBOUR_AREA, PROVINCE].map(String));

      // 자리에서 빼면 값도 닫힌다. 자리가 하나도 없는 계정의 목록은 좁히지 않는다.
      await rewrite(owner, "update app.account_seat set removed_at = '2026-12-05T00:00:00Z', removed_by_principal_id = 1 where workspace_id = 2");
      expect(new Set(await accessOf(2n))).toEqual(new Set(["out-of-seat"]));
      expect(await scopeOf(2n)).toEqual(["좁히지 않음"]);

      // 이용권이 없으면 자리 안인지를 말하지 않는다.
      await rewrite(owner, "update app.account_pass set ends_at = '2026-12-01T00:00:00Z' where workspace_id = 3");
      expect(new Set(await accessOf(3n))).toEqual(new Set(["no-seat"]));

      // 점검 계정은 이용권도 자리도 없이 값 화면을 연다(ADR 0151).
      await rewrite(owner, "update app.workspace set kind = 'probe' where workspace_id = 2");
      expect(new Set(await accessOf(2n))).toEqual(new Set(["granted"]));
      expect(await scopeOf(2n)).toEqual(["좁히지 않음"]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
