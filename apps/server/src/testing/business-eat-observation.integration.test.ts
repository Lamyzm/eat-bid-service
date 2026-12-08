import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import {
  DrizzleAccountRepository,
  type AccountDatabase,
} from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import type { BusinessEatObservation } from "../modules/procurement/application/business-eat-observation-store";
import {
  DrizzleBusinessEatObservationStore,
  type BusinessEatObservationDatabase,
} from "../modules/procurement/infrastructure/drizzle/drizzle-business-eat-observation-store";
import { withAccountDatabase } from "../../fixtures/account.fixture";

describe("eaT 관측 저장", () => {
  test("같은 공고를 여러 번 열어도 같은 내용은 한 줄이고, 판정·금액이 바뀌면 새 줄이다 — API 역할로 쓴다", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      const account = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
      const initialized = await account.initializeAccount({ subject: "eat-observation-1", workspaceName: "내 워크스페이스" });
      const registered = await account.registerBusiness({
        workspaceId: initialized.workspace.workspaceId,
        principalId: initialized.principalId,
        businessNumber: "9000000016",
      });
      if (registered.kind !== "registered") throw new Error("등록이 되지 않았다");
      const store = new DrizzleBusinessEatObservationStore(drizzle({ client: api }) as unknown as BusinessEatObservationDatabase);
      const at = (time: string) => Temporal.Instant.from(`2026-12-07T${time}:00Z`);
      const observation = (over: Partial<BusinessEatObservation>): BusinessEatObservation => ({
        workspaceId: initialized.workspace.workspaceId,
        registeredBusinessId: registered.business.registeredBusinessId,
        auctionAttemptId: 501n,
        ability: { able: true },
        submittedAmount: null,
        observedAt: at("01:00"),
        ...over,
      });

      // 넣기 전에 세 번 열었다. 같은 내용이라 줄이 늘지 않는다 — 늦게 온 이른 시각도 처음 시각을 당긴다.
      await store.record(observation({ observedAt: at("01:10") }));
      await store.record(observation({ observedAt: at("01:20") }));
      await store.record(observation({ observedAt: at("01:00") }));
      // 넣은 뒤 열었다. 금액이 생겨 새 줄이다.
      const amount = krw(canonicalDecimal("3532994.00", 2));
      await store.record(observation({ submittedAmount: amount, observedAt: at("02:00") }));
      // 마감 뒤에는 eaT가 넣을 수 없다고 한다. 사유가 다르면 다른 관측이다.
      const closed = { able: false, reason: "진행중 일 때만 입찰가능합니다." } as const;
      await store.record(observation({ ability: closed, submittedAmount: amount, observedAt: at("09:00") }));
      await store.record(observation({ ability: closed, submittedAmount: amount, observedAt: at("09:30") }));

      const rows = await owner.unsafe(`
        select bid_able, bid_limit_reason, submitted_amount::text as amount, observed_count,
               to_char(first_observed_at at time zone 'UTC', 'HH24:MI') as first_at,
               to_char(last_observed_at at time zone 'UTC', 'HH24:MI') as last_at
          from app.business_eat_observation
         order by first_observed_at
      `);
      expect(rows.map((row) => ({ ...row }))).toEqual<object[]>([
        { bid_able: true, bid_limit_reason: null, amount: null, observed_count: 3, first_at: "01:00", last_at: "01:20" },
        { bid_able: true, bid_limit_reason: null, amount: "3532994.00", observed_count: 1, first_at: "02:00", last_at: "02:00" },
        { bid_able: false, bid_limit_reason: "진행중 일 때만 입찰가능합니다.", amount: "3532994.00", observed_count: 2, first_at: "09:00", last_at: "09:30" },
      ]);

      // 넣을 수 있다는 판정에 사유를 붙이는 쓰기는 표가 막는다.
      const violation = await owner.unsafe(`
        insert into app.business_eat_observation (
          workspace_id, registered_business_id, auction_attempt_id, bid_able, bid_limit_reason, first_observed_at, last_observed_at
        ) values (${initialized.workspace.workspaceId}, ${registered.business.registeredBusinessId}, 502, true, '사유', now(), now())
      `).then(() => null, (error: unknown) => error);
      expect(String(violation)).toContain("business_eat_observation_reason_only_when_unable");
    });
  }, 180_000);
});
