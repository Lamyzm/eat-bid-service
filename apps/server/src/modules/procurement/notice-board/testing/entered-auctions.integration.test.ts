// docker PostgreSQL이 필요한 통합 테스트다. 확장이 남긴 eaT 관측과 공고 개정본만으로 `넣음`이 서는지 — 다른 계정의 투찰, 이미 개찰한 공고, 열어 보기만 한
// 공고, 오래된 관측을 빼는지 — 를 운영 최소 권한 역할(`api`)로 확인한다(#1334).
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { DrizzleAccountRepository, type AccountDatabase } from "../../../account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../../../account/infrastructure/drizzle/drizzle-registered-business-reader";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { FACETS_NOW, openAuctionFacetsDatabase } from "../../../../../fixtures/open-auction-facets.fixture";
import { ListMyEnteredAuctions } from "../application/list-my-entered-auctions";
import { DrizzleEnteredAuctionReader } from "../infrastructure/drizzle/drizzle-entered-auction-reader";

/** 8008(12-22 03:00Z에 개찰)이 12-26으로 밀린 새 개정본이다. 관측 번호가 커서 최신이다. */
const postponed8008 = `
  insert into ingest.raw_observation
    (observation_id, run_id, request_unit_id, source, endpoint, request_params, fetched_at, http_status, content_sha256)
  overriding system value
  select observation_id + 1, run_id, request_unit_id, source, endpoint, '{"again":true}', '2026-12-23T00:50:00Z', 200, content_sha256
    from ingest.raw_observation;
  insert into ingest.normalized_record
    (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload, parser_version, normalized_at)
  overriding system value
  select 900001, max(observation_id), 'auction.v2', 'external-8008', '{}', 'eat-v2', '2026-12-23T00:51:00Z' from ingest.raw_observation;
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, source_status, title, opened_at,
     base_amount, currency, lineage_observed)
  overriding system value
  select 900001, 8008, 900001, max(observation_id), '${"f".repeat(64)}', 'OPEN', '급식 육류 미룬 공고', '2026-12-26T03:00:00Z', 1000000.00, 'KRW', false
    from ingest.raw_observation;
`;

describe("개찰 전 넣은 공고 PostgreSQL 읽기(#1334)", () => {
  test("내 계정이 금액을 확인한 개찰 전 공고만 넣은 사업장과 함께 최근 확인 순으로 낸다", async () => {
    await openAuctionFacetsDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const open = async (subject: string, numbers: readonly string[]) => {
        const { workspace, principalId } = await account.initializeAccount({ subject, workspaceName: `${subject} 워크스페이스` });
        const ids: bigint[] = [];
        for (const businessNumber of numbers) {
          const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber });
          if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
          ids.push(registered.business.registeredBusinessId);
        }
        return { workspaceId: workspace.workspaceId, ids };
      };
      const mine = await open("entered-1334", ["9000000016", "9000000035"]);
      const others = await open("entered-1334-other", ["2208162517"]);
      const [first, second] = [mine.ids[0]!, mine.ids[1]!];
      await owner.unsafe(postponed8008);
      const observe = (workspaceId: bigint, businessId: bigint, attempt: number, amount: string | null, at: string) => owner`
        insert into app.business_eat_observation
          (workspace_id, registered_business_id, auction_attempt_id, bid_able, submitted_amount, first_observed_at, last_observed_at)
        values (${workspaceId}, ${businessId}, ${attempt}, true, ${amount}, ${at}, ${at})`;

      // 8001은 두 사업장이 넣었고 둘째가 금액을 고쳤다. 금액을 본 뒤에 금액 칸이 빈 것을 읽었어도 공고는 남고, 확인 시각은 금액을 본 시각이다.
      await observe(mine.workspaceId, first, 8001, "900000.00", "2026-12-23T00:10:00Z");
      await observe(mine.workspaceId, second, 8001, "890000.00", "2026-12-23T00:12:00Z");
      await observe(mine.workspaceId, second, 8001, "891000.00", "2026-12-23T00:20:00Z");
      await observe(mine.workspaceId, first, 8001, null, "2026-12-23T00:40:00Z");
      // 8005는 개찰 시각을 모른다. 개찰했다고 볼 근거가 없어 남긴다.
      await observe(mine.workspaceId, first, 8005, "700000.00", "2026-12-23T00:30:00Z");
      // 8003은 열어 보기만 했다. 넣음이 아니라 모름이라 목록에 없다.
      await observe(mine.workspaceId, first, 8003, null, "2026-12-23T00:31:00Z");
      // 8008은 옛 개정본으로는 이미 개찰했지만 최신 개정본에서 밀렸다.
      await observe(mine.workspaceId, second, 8008, "600000.00", "2026-12-21T09:00:00Z");
      // 8006은 45일보다 오래된 관측이다.
      await observe(mine.workspaceId, first, 8006, "500000.00", "2026-11-01T00:00:00Z");
      // 8002는 다른 계정이 넣었다. 내 응답 어디에도 드러나면 안 된다.
      await observe(others.workspaceId, others.ids[0]!, 8002, "800000.00", "2026-12-23T00:35:00Z");
      await observe(others.workspaceId, others.ids[0]!, 8001, "870000.00", "2026-12-23T00:50:00Z");

      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const listAt = async (now: string, workspaceId: bigint, businessIds: readonly bigint[] | null = null) => {
        const useCase = new ListMyEnteredAuctions(
          snapshot, new DrizzleRegisteredBusinessReader(), new DrizzleEnteredAuctionReader(), fixedClock(Temporal.Instant.from(now)),
        );
        const record = await new EffectRunner().run(useCase.execute({ workspaceId, businessIds }));
        expect(record.truncated).toBe(false);
        return record.auctions.map((auction) => [auction.auctionAttemptId, auction.bids.map((bid) => bid.registeredBusinessId), auction.observedAt.toString()]);
      };

      expect(await listAt(FACETS_NOW, mine.workspaceId)).toEqual([
        [8005n, [first], "2026-12-23T00:30:00Z"],
        [8001n, [first, second], "2026-12-23T00:20:00Z"],
        [8008n, [second], "2026-12-21T09:00:00Z"],
      ]);
      expect(await listAt(FACETS_NOW, mine.workspaceId, [second])).toEqual([
        [8001n, [second], "2026-12-23T00:20:00Z"],
        [8008n, [second], "2026-12-21T09:00:00Z"],
      ]);
      // 고쳐 넣은 금액이 남고 기초금액 대비 %는 최신 개정본의 기초금액으로 센다. 8001의 둘째 사업장은 890,000원을 891,000원으로 고쳤다.
      const amounts = await new EffectRunner().run(new ListMyEnteredAuctions(
        snapshot, new DrizzleRegisteredBusinessReader(), new DrizzleEnteredAuctionReader(), fixedClock(Temporal.Instant.from(FACETS_NOW)),
      ).execute({ workspaceId: mine.workspaceId, businessIds: null }));
      const bidsOf = (id: bigint) => amounts.auctions.find((auction) => auction.auctionAttemptId === id)?.bids.map((bid) => [bid.registeredBusinessId, bid.amount.amount as string, bid.rate as string | null]);
      expect(bidsOf(8001n)).toEqual([[first, "900000.00", "90.0000"], [second, "891000.00", "89.1000"]]);
      expect(bidsOf(8008n)).toEqual([[second, "600000.00", "60.0000"]]);
      // 8001의 개찰 예정 시각(05:00Z)이 되면 개찰 전 목록에서 빠진다.
      expect((await listAt("2026-12-23T05:00:00Z", mine.workspaceId)).map(([id]) => id)).toEqual([8005n, 8008n]);
      expect(await listAt(FACETS_NOW, others.workspaceId)).toEqual([
        [8001n, [others.ids[0]!], "2026-12-23T00:50:00Z"],
        [8002n, [others.ids[0]!], "2026-12-23T00:35:00Z"],
      ]);

      // 사업장과 워크스페이스의 짝이 어긋난 줄이 생겨도 다른 계정의 투찰은 새지 않는다.
      const crossed = await snapshot.run((handle) => new DrizzleEnteredAuctionReader().listBeforeOpening(handle, {
        workspaceId: mine.workspaceId,
        registeredBusinessIds: others.ids,
        asOf: Temporal.Instant.from(FACETS_NOW),
        observedFrom: Temporal.Instant.from("2026-12-01T00:00:00Z"),
        limit: 10,
      }));
      expect(crossed).toEqual([]);
      const top = await snapshot.run((handle) => new DrizzleEnteredAuctionReader().listBeforeOpening(handle, {
        workspaceId: mine.workspaceId,
        registeredBusinessIds: mine.ids,
        asOf: Temporal.Instant.from(FACETS_NOW),
        observedFrom: Temporal.Instant.from("2026-12-01T00:00:00Z"),
        limit: 1,
      }));
      expect(top.map((auction) => auction.auctionAttemptId)).toEqual([8005n]);
    });
    await openAuctionFacetsDatabase.expectOwnedContainersCleanedUp();
  }, 240_000);
});
