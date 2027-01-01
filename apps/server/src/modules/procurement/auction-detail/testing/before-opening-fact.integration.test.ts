// docker PostgreSQL이 필요한 통합 테스트다. API 역할로 화면 장부와 확장 관측을 쓰고 같은 역할로 개찰 전 칸의 사실을 읽는다 — 운영에서 서버가
// 쓰는 역할의 권한(GRANT)과 마감 전에 보인 값 고르기, 고쳐 넣은 금액은 실제 질의를 돌려야 닫힌다. 마감 전 마지막 참여 수는
// `organization-attempts.fixture`의 회차 위에 목록 스냅숏 시계열을 심어 본다.
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import {
  DrizzleAccountRepository,
  type AccountDatabase,
} from "../../../account/infrastructure/drizzle/drizzle-account-repository";
import type { BidDisplayEntry } from "../../application/bid-display-ledger";
import { DrizzleBidDisplayLedger, type BidDisplayLedgerDatabase } from "../../infrastructure/drizzle/drizzle-bid-display-ledger";
import {
  DrizzleBusinessEatObservationStore,
  type BusinessEatObservationDatabase,
} from "../../infrastructure/drizzle/drizzle-business-eat-observation-store";
import type { AuctionReadDatabase } from "../../infrastructure/drizzle/drizzle-auction-reader";
import { DrizzleBeforeOpeningFactReader } from "../infrastructure/drizzle/drizzle-before-opening-fact-reader";
import { withAccountDatabase } from "../../../../../fixtures/account.fixture";
import { withSeededDatabase } from "../../../../../fixtures/organization-attempts.fixture";

const AUCTION = 9301n;
const CLOSES_AT = Temporal.Instant.from("2026-11-30T15:00:00Z");
const at = (time: string) => Temporal.Instant.from(`2026-11-30T${time}:00Z`);
const rate = (text: string) => baseRelativeBidRate(canonicalDecimal(text, 4));

function entry(supplierPartyId: bigint | null, method: BidDisplayEntry["method"], text: string): BidDisplayEntry {
  return {
    auctionAttemptId: AUCTION,
    supplierPartyId,
    method,
    methodVersion: "test-1",
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    baseRelativeRates: [rate(text)],
    singleBaseRelativeRate: null,
    basisPeriod: null,
    basisObservedThrough: null,
    basisCount: null,
  };
}

describe("공고 상세 개찰 전 칸의 계정 사실(#1245)", () => {
  test("마감 전 보인 값은 나중에 보인 것이 앞이고 업체 없는 번호의 줄도 읽으며, 마감 뒤 처음 보인 줄과 아침 갱신 줄은 읽지 않는다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const account = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
      const initialized = await account.initializeAccount({ subject: "before-opening-1", workspaceName: "내 워크스페이스" });
      const workspaceId = initialized.workspace.workspaceId;
      const ledger = new DrizzleBidDisplayLedger(drizzle({ client: api }) as unknown as BidDisplayLedgerDatabase);
      await ledger.record({ workspaceId, servedAt: at("09:00"), entries: [entry(7701n, "learned", "88.1000"), entry(null, "national-rule", "88.0500")] });
      // 같은 업체가 마감 전에 다른 값을 받았다. 나중 값이 앞이고, 앞서 본 값도 남는다.
      await ledger.record({ workspaceId, servedAt: at("12:00"), entries: [entry(7701n, "segment-pick", "88.2000")] });
      // 전국 규칙의 다음 순위를 받은 업체와, 업체로 이어지지 않은 사업장이 받은 K2 번호다.
      await ledger.record({ workspaceId, servedAt: at("12:10"), entries: [entry(7702n, "national-rule", "88.0900")] });
      await ledger.record({ workspaceId, servedAt: at("12:20"), entries: [entry(null, "learned", "88.0700"), entry(null, "market-pick", "88.9100")] });
      // 물은 적 없는 업체, 아침 갱신 줄, 마감 뒤에 처음 보인 줄은 읽지 않는다.
      await ledger.record({ workspaceId, servedAt: at("12:30"), entries: [entry(7799n, "learned", "88.9000"), entry(null, "morning-habit", "88.7000")] });
      await ledger.record({ workspaceId, servedAt: at("16:00"), entries: [entry(7701n, "market-pick", "88.4000"), entry(null, "national-rule", "88.6000")] });

      const reader = new DrizzleBeforeOpeningFactReader(drizzle({ client: api }) as unknown as AuctionReadDatabase);
      const served = await reader.servedBefore({ workspaceId, auctionAttemptId: AUCTION, before: CLOSES_AT, supplierPartyIds: [7701n, 7702n] });
      expect(served.map((row) => `${row.supplierPartyId ?? "계정"} ${row.method} ${row.methodVersion} ${row.baseRelativeRate} ${row.lastServedAt.toString()}`)).toEqual([
        "계정 learned test-1 88.0700 2026-11-30T12:20:00Z",
        "7702 national-rule test-1 88.0900 2026-11-30T12:10:00Z",
        "7701 segment-pick test-1 88.2000 2026-11-30T12:00:00Z",
        "계정 national-rule test-1 88.0500 2026-11-30T09:00:00Z",
        "7701 learned test-1 88.1000 2026-11-30T09:00:00Z",
      ]);
      // 다른 계정의 장부는 읽지 않는다.
      const other = await account.initializeAccount({ subject: "before-opening-2", workspaceName: "다른 워크스페이스" });
      expect(await reader.servedBefore({ workspaceId: other.workspace.workspaceId, auctionAttemptId: AUCTION, before: CLOSES_AT, supplierPartyIds: [7701n] })).toEqual([]);
    });
  }, 180_000);

  test("넣은 금액은 사업장마다 가장 나중 관측의 금액이고, 금액 없는 관측과 본 적 없는 사업장은 없다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const account = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
      const initialized = await account.initializeAccount({ subject: "before-opening-3", workspaceName: "내 워크스페이스" });
      const register = async (businessNumber: string) => {
        const registered = await account.registerBusiness({ workspaceId: initialized.workspace.workspaceId, principalId: initialized.principalId, businessNumber });
        if (registered.kind !== "registered") throw new Error("등록이 되지 않았다");
        return registered.business.registeredBusinessId;
      };
      const first = await register("9000000016");
      const second = await register("9000000020");
      const store = new DrizzleBusinessEatObservationStore(drizzle({ client: api }) as unknown as BusinessEatObservationDatabase);
      const observe = (registeredBusinessId: bigint, amount: string | null, time: string) => store.record({
        workspaceId: initialized.workspace.workspaceId,
        registeredBusinessId,
        auctionAttemptId: AUCTION,
        ability: { able: true },
        submittedAmount: amount === null ? null : krw(canonicalDecimal(amount, 2)),
        observedAt: at(time),
      });
      await observe(first, "881000.00", "10:00");
      // 고쳐 넣었다 — 나중 금액이 남는다.
      await observe(first, "882500.00", "11:00");
      await observe(second, null, "11:30");

      const reader = new DrizzleBeforeOpeningFactReader(drizzle({ client: api }) as unknown as AuctionReadDatabase);
      const amounts = await reader.submittedAmounts({ registeredBusinessIds: [first, second], auctionAttemptId: AUCTION });
      expect([...amounts.entries()].map(([id, money]) => `${id === first ? "첫째" : "둘째"} ${money.amount}`)).toEqual(["첫째 882500.00"]);
      expect((await reader.submittedAmounts({ registeredBusinessIds: [], auctionAttemptId: AUCTION })).size).toBe(0);
    });
  }, 180_000);
});

/**
 * 참여 수 시계열이다. 102 회차를 마감 전 12곳, 마감 뒤 20곳으로 관측했고 참여 수가 빈 관측이 하나 섞였다. build는 만드는 중 상태로 시작해
 * 검증·활성 차례를 밟아야 읽힌다(만드는 중인 build의 관측은 시계열의 점이 아니다).
 */
const participationSeed = `
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  select 1245, 'open_auction_snapshot', source_release_id, 'open-1245', builder_version, null, 'building', as_of, started_at
    from mart.build where build_id = 501;
  insert into mart.open_auction_snapshot (build_id, auction_attempt_id, observed_at, observation_id, bid_count)
  values (1245, 102, '2026-11-30T10:00:00Z', 203, 8),
         (1245, 102, '2026-11-30T14:00:00Z', 203, 12),
         (1245, 102, '2026-11-30T14:30:00Z', 203, null),
         (1245, 102, '2026-11-30T16:00:00Z', 203, 20);
  update mart.build set status = 'verified', computed_at = as_of, row_count = 4 where build_id = 1245;
  update mart.build set status = 'active', activated_at = as_of where build_id = 1245;
`;

test("마감 전 마지막 참여 수는 마감 뒤 관측과 참여 수가 빈 관측을 건너뛴 가장 나중 관측이다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleBeforeOpeningFactReader(drizzle({ client }) as unknown as AuctionReadDatabase);
    const before = await reader.participationBefore({ auctionAttemptId: 102n, before: CLOSES_AT });
    expect(before === null ? null : `${before.bidCount} ${before.observedAt.toString()}`).toBe("12 2026-11-30T14:00:00Z");
    expect(await reader.participationBefore({ auctionAttemptId: 102n, before: Temporal.Instant.from("2026-11-30T09:00:00Z") })).toBeNull();
  }, async (client) => {
    await client.unsafe(participationSeed);
  });
}, 180_000);
