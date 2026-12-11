// docker PostgreSQL이 필요한 통합 테스트다. 고객 준비 상태의 두 사실(사업장별 가장 이른 eaT 관측, 취소하지 않은 이용권 줄)을
// API 역할로 읽어 SQL·권한·회수 제외·남의 계정 분리를 고정한다(#693).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Temporal } from "@eatbid/domain";

import {
  DrizzleAccountRepository,
  type AccountDatabase,
} from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleReadinessReader } from "../modules/account/infrastructure/drizzle/drizzle-readiness-reader";
import {
  DrizzleBusinessEatObservationStore,
  type BusinessEatObservationDatabase,
} from "../modules/procurement/infrastructure/drizzle/drizzle-business-eat-observation-store";
import { withAccountDatabase } from "../../fixtures/account.fixture";

const at = (text: string) => Temporal.Instant.from(text);

describe("고객 준비 상태 PostgreSQL 경계", () => {
  test("회수하지 않은 사업장마다 가장 이른 관측을 읽고, 취소하지 않은 이용권 줄만 읽으며, 남의 계정은 섞지 않는다", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      const account = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
      const mine = await account.initializeAccount({ subject: "readiness-1", workspaceName: "내 워크스페이스" });
      const other = await account.initializeAccount({ subject: "readiness-2", workspaceName: "다른 워크스페이스" });
      const register = async (who: typeof mine, businessNumber: string) => {
        const registered = await account.registerBusiness({
          workspaceId: who.workspace.workspaceId,
          principalId: who.principalId,
          businessNumber,
        });
        if (registered.kind !== "registered") throw new Error("등록이 되지 않았다");
        return registered.business.registeredBusinessId;
      };
      const connected = await register(mine, "9000000016");
      const notYet = await register(mine, "1248100998");
      const revoked = await register(mine, "2208162517");
      const othersBusiness = await register(other, "1208800767");

      const store = new DrizzleBusinessEatObservationStore(drizzle({ client: api }) as unknown as BusinessEatObservationDatabase);
      const observe = (workspaceId: bigint, registeredBusinessId: bigint, observedAt: string, able: boolean) => store.record({
        workspaceId,
        registeredBusinessId,
        auctionAttemptId: 501n,
        ability: able ? { able: true } : { able: false, reason: "진행중 일 때만 입찰가능합니다." },
        submittedAmount: null,
        observedAt: at(observedAt),
      });
      // 같은 사업장의 두 줄 가운데 이른 것이 첫 관측이다.
      await observe(mine.workspace.workspaceId, connected, "2026-12-10T05:00:00Z", true);
      await observe(mine.workspace.workspaceId, connected, "2026-12-09T01:00:00Z", false);
      await observe(mine.workspace.workspaceId, revoked, "2026-12-08T01:00:00Z", true);
      await observe(other.workspace.workspaceId, othersBusiness, "2026-12-01T01:00:00Z", true);
      await account.revokeBusiness({
        workspaceId: mine.workspace.workspaceId,
        registeredBusinessId: revoked,
      });

      const workspaceId = mine.workspace.workspaceId;
      const principalId = mine.principalId;
      await owner.unsafe(`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at, canceled_at)
        values (${workspaceId}, '2026-11-30T15:00:00Z', '2026-12-14T15:00:00Z', 'payment', ${principalId}, now(), null),
               (${workspaceId}, '2026-12-14T15:00:00Z', '2027-01-14T15:00:00Z', 'payment', ${principalId}, now(), null),
               (${other.workspace.workspaceId}, '2026-11-30T15:00:00Z', '2027-11-30T15:00:00Z', 'free', ${other.principalId}, now(), null)
      `);
      await owner.unsafe(`
        insert into app.account_pass
          (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at, canceled_at, canceled_by_principal_id)
        values (${workspaceId}, '2027-01-14T15:00:00Z', '2027-02-14T15:00:00Z', 'payment', ${principalId}, now(), now(), ${principalId})
      `);

      const facts = await new DrizzleReadinessReader(drizzle({ client: api }) as unknown as AccountDatabase).read(workspaceId);
      expect(facts.businesses).toEqual([
        { registeredBusinessId: connected, firstEatObservedAt: at("2026-12-09T01:00:00Z") },
        { registeredBusinessId: notYet, firstEatObservedAt: null },
      ]);
      expect(facts.passes.map((pass) => [pass.startsAt.toString(), pass.endsAt.toString()])).toEqual([
        ["2026-11-30T15:00:00Z", "2026-12-14T15:00:00Z"],
        ["2026-12-14T15:00:00Z", "2027-01-14T15:00:00Z"],
      ]);
    });
  }, 300_000);

  test("사업장도 이용권도 없는 계정은 빈 사실이다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const account = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
      const fresh = await account.initializeAccount({ subject: "readiness-3", workspaceName: "새 워크스페이스" });
      const facts = await new DrizzleReadinessReader(drizzle({ client: api }) as unknown as AccountDatabase)
        .read(fresh.workspace.workspaceId);
      expect(facts).toEqual({ businesses: [], passes: [] });
    });
  }, 300_000);
});
