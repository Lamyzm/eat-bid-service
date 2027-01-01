// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 기관 41 회차에 낙찰 결정·단독입찰·예정가격 모름·격리·오래된 회차를 얹어, 학교의 처음 회차부터의
// 조회와 내가 넣은 값(#1612)이 이미 있는 지난 회차(`listOrganizationRounds`)·장부와 같은 답을 내는지 운영 최소 권한 역할로 확인한다.
import { describe, expect, test } from "bun:test";
import { myOrganizationBidsV1ResponseSchema, organizationRoundHistoryV1ResponseSchema } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { ledgerRow } from "../../application/auction-ledger-row";
import { DrizzleAuctionLedgerReader } from "../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { ListMyOrganizationBids } from "../application/list-my-organization-bids";
import { ListOrganizationRoundHistory, type ListOrganizationRoundHistoryInput } from "../application/list-organization-round-history";
import { ListOrganizationRounds } from "../application/list-organization-rounds";
import { DrizzleOrganizationOwnBidReader } from "../infrastructure/drizzle/drizzle-organization-own-bid-reader";
import { DrizzleOrganizationRoundHistoryReader } from "../infrastructure/drizzle/drizzle-organization-round-history-reader";
import { DrizzleOrganizationRoundReader } from "../infrastructure/drizzle/drizzle-organization-round-reader";
import { toMyOrganizationBidsResponse, toOrganizationRoundHistoryResponse } from "../presentation/http/organization-round-history.presenter";
import { disposableDatabase } from "../../../../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, seedOwnBid, TARGET_ORGANIZATION_ID } from "../../../../../fixtures/own-bid.fixture";

/** 지금은 2026-12-15 12:00 KST다. 명단을 공개한 회차의 끝은 11:40이다. */
const NOW = Temporal.Instant.from("2026-12-15T03:00:00Z");

interface RoundSeed {
  readonly attempt: number;
  readonly openedAt: string;
  /** 예정가격이다. 적지 않으면 990,000원이다. 기초금액은 모두 1,000,000원이라 1원이 기초금액 대비 0.0001%다. */
  readonly planned?: string;
  readonly floor?: string;
  /** `[업체, 투찰률, 명단 금액]` 줄이다. 금액을 적지 않으면 `rosterAmount`이고, null이면 원천이 금액을 주지 않은 줄이다. `roster`를 적지 않으면 명단을 관측하지 못한 회차다. */
  readonly roster?: readonly (readonly [party: 7701 | 7702, rate: string, amount?: number | null])[];
  /** 낙찰 결정이 난 명단 줄 번호다. */
  readonly awarded?: number;
  readonly soloBid?: "allowed" | "not-allowed";
  readonly quarantined?: boolean;
}

/**
 * 투찰률 × 예정가격 990,000원보다 4원 높은 금액이다. 원천은 투찰률을 넷째 자리부터 버려 적으므로 명단 금액은 환산한 금액보다 몇 원 높다. 그 차이를 두어야
 * 금액을 읽지 않고 투찰률에서 환산한 조회가 이 시험에서 떨어진다(#1604).
 */
const rosterAmount = (rate: string): bigint => (BigInt(rate.replace(".", "")) * 99n + 9n) / 10n + 4n;

/** fixture의 대량 회차(8200번대)에 사실을 얹는다. 회차마다 결과를 정하는 길이 다르다. */
const ROUNDS: readonly RoundSeed[] = [
  // 낙찰 결정이 난 줄도 다른 줄도 하한 아래다. 명단으로 셈하면 유찰이지만 결정을 따라야 한다.
  { attempt: 8200, openedAt: "2026-12-01T02:00:00Z", roster: [[7701, "89.100"], [7702, "89.500"]], awarded: 1 },
  // 낙찰 결정이 없고 하한 위가 둘이다. 하한 위 최저가 낙찰값이고, 하한 아래로 넣은 줄은 내 값으로만 남는다. 투찰률이 같은 두 줄은 금액이 낮은 쪽이 내 값이다.
  // 마지막 줄은 투찰률을 쓸 수 없는 줄이라 그 금액도 내 값이 아니다.
  {
    attempt: 8201, openedAt: "2026-11-20T02:00:00Z",
    roster: [[7701, "89.900"], [7702, "88.000"], [7702, "90.200"], [7701, "90.300"], [7701, "89.900", 890_012], [7701, "0.000"]],
  },
  // 낙찰 결정이 없고 모두 하한 아래다.
  { attempt: 8202, openedAt: "2026-11-10T02:00:00Z", roster: [[7701, "89.001"], [7702, "88.000"]] },
  // 하한 위가 한 업체뿐이다. 단독입찰을 허용하면 낙찰, 허용하지 않으면 유찰, 모르면 판정 불가다. 8203은 명단에 금액이 없어 투찰률에서 환산한다.
  { attempt: 8203, openedAt: "2026-10-20T02:00:00Z", roster: [[7701, "90.100", null]], soloBid: "allowed" },
  { attempt: 8204, openedAt: "2026-10-10T02:00:00Z", roster: [[7701, "90.100"]], soloBid: "not-allowed" },
  { attempt: 8205, openedAt: "2026-09-20T02:00:00Z", roster: [[7701, "90.100"]] },
  // 예정가격 0은 모름이다. 결정이 있어도 기초금액 대비 %로 옮길 수 없다.
  { attempt: 8206, openedAt: "2026-09-10T02:00:00Z", planned: "0.00", roster: [[7701, "90.100"], [7702, "90.200"]], awarded: 0 },
  { attempt: 8207, openedAt: "2026-08-20T02:00:00Z" },
  // 여덟 해 전 회차다. 지난 24달을 읽는 조회에는 없다. 낙찰 줄에 명단 금액이 없으면 결정 표의 금액이 아니라 투찰률에서 환산한다.
  { attempt: 8208, openedAt: "2018-04-02T02:00:00Z", floor: "88.000", roster: [[7701, "88.123", null], [7702, "88.500"]], awarded: 0 },
  // 명단의 값이 쓸 수 없는 자리표시자다. 넣은 회차이지만 값은 모른다.
  { attempt: 8209, openedAt: "2018-03-02T02:00:00Z", roster: [[7701, "0.000"], [7702, "90.700"], [7702, "90.800"]], soloBid: "allowed" },
  // 격리된 회차와 명단 공개 전(10분 전 개찰) 회차는 싣지 않는다.
  { attempt: 8210, openedAt: "2026-11-25T02:00:00Z", roster: [[7701, "90.100"], [7702, "90.200"]], awarded: 0, quarantined: true },
  { attempt: 8211, openedAt: "2026-12-15T02:50:00Z", roster: [[7701, "90.100"], [7702, "90.200"]], awarded: 0 },
];

const MEATS = [8201, 8208];

function roundSql(round: RoundSeed): string {
  const revision = round.attempt + 1000;
  const observation = round.attempt - 2000;
  const { openedAt, floor = "90.000", planned = "990000.00", roster } = round;
  // `amount`와 결정 표의 `awarded_amount`는 화면 값에 쓰지 않는 원천 계산값이다. 읽으면 90%로 드러난다(ADR 0041).
  const bids = (roster ?? []).map(([party, rate, amount = rosterAmount(rate)], ordinal) => `
    insert into core.bid_submission (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id,
      amount, effective_amount, currency, bid_rate, rank, source_status_code_value_id, observation_id)
    values (${revision}, ${round.attempt}, '${openedAt}', ${ordinal}, ${party + 100}, ${party}, 900000.00, ${amount}, 'KRW', ${rate}, ${ordinal + 1}, 7201, ${observation});`);
  const winner = round.awarded === undefined ? undefined : roster?.[round.awarded];
  return `
    update core.auction_revision set opened_at = '${openedAt}', roster_submission_count = ${roster === undefined ? "null" : roster.length}
     where auction_revision_id = ${revision};
    update mart.org_round_summary set opened_at = '${openedAt}', base_amount = 1000000.00, planned_amount = ${planned}, floor_rate = ${floor},
      quarantine_reason = ${round.quarantined === true ? "'opening-gap-over-45-days'" : "null"}
     where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = ${round.attempt};
    ${bids.join("")}
    ${winner === undefined ? "" : `
    insert into core.award_decision (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id,
      awarded_at, awarded_amount, currency, awarded_rate, source_status_code_value_id, observation_id)
    values (${revision}, ${round.attempt}, ${round.awarded}, ${winner[0] + 100}, ${winner[0]}, '${openedAt}', 900000.00, 'KRW', ${winner[1]}, 7202, ${observation});`}
    ${round.soloBid === undefined ? "" : `
    insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
    values (${revision}, ${round.soloBid === "allowed" ? 7601 : 7602}, 'solo_bid_method');`}`;
}

const roundSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7600, 'eat:solo-bid-method', 'aT', 'source-managed', 'effective-dated'),
    (7690, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (7601, 7600, '001'), (7602, 7600, '002'), (7691, 7690, '육류');
  ${ROUNDS.map(roundSql).join("")}
  insert into mart.org_round_summary_item (build_id, auction_attempt_id, item_code_value_id)
  values ${MEATS.map((attempt) => `(${ACTIVE_BUILD_ID}, ${attempt}, 7691)`).join(", ")};
`;

const schoolDatabase = disposableDatabase({
  task: "1612-round-history",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(roundSeed); } }),
});

const input = (overrides: Partial<ListOrganizationRoundHistoryInput> = {}): ListOrganizationRoundHistoryInput => ({
  organizationId: TARGET_ORGANIZATION_ID,
  itemFilter: { kind: "all" },
  ...overrides,
});

describe("학교의 처음 회차부터 지금까지 PostgreSQL 읽기(#1612)", () => {
  test("여덟 해 전 회차까지 빠짐없이 싣고 회차마다 낙찰값과 하한이 지난 회차 조회와 같다", async () => {
    await schoolDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const history = new ListOrganizationRoundHistory(new DrizzleOrganizationRoundHistoryReader(database), fixedClock(NOW));
      const read = async (overrides: Partial<ListOrganizationRoundHistoryInput> = {}) =>
        organizationRoundHistoryV1ResponseSchema.parse(toOrganizationRoundHistoryResponse(await Effect.runPromise(history.execute(input(overrides)))));

      const all = await read();
      expect(all.rounds.map((round) => [round.auctionId, round.winning?.value ?? null, round.floor?.value ?? null])).toEqual([
        ["8200", "88.6054", "89.1000"],
        ["8201", "89.2984", "89.1000"],
        ["8202", null, "89.1000"],
        ["8203", "89.1990", "89.1000"],
        ["8204", null, "89.1000"],
        ["8205", null, "89.1000"],
        ["8206", null, null],
        ["8207", null, "89.1000"],
        ["8208", "87.2418", "87.1200"],
        ["8209", "89.7934", "89.1000"],
      ]);
      expect(all.meta).toMatchObject({
        sampleCount: 10, openedBefore: "2026-12-15T02:40:00Z", lineage: { buildId: ACTIVE_BUILD_ID.toString() }, collected: { publicationsAfterBuild: 0 },
      });

      // 회차마다 그 시각의 앞뒤 24달을 지난 회차 조회로 읽어 견준다. 결과를 정하지 못한 회차도 같은 답이어야 한다.
      const rounds = new ListOrganizationRounds(new DrizzleOrganizationRoundReader(database), fixedClock(NOW));
      const states = new Set<string>();
      for (const round of all.rounds) {
        const near = await Effect.runPromise(rounds.execute({
          ...input(), months: 24, floorRate: null, before: null, around: Temporal.Instant.from(round.openedAt), pointsLimit: 0,
        }));
        const same = near.rounds.find((candidate) => candidate.auctionAttemptId === BigInt(round.auctionId));
        if (same === undefined) throw new Error(`지난 회차 조회에 ${round.auctionId}이 없다`);
        states.add(same.outcome.state);
        expect([round.auctionId, round.openedAt, round.winning?.value ?? null, round.floor?.value ?? null]).toEqual([
          round.auctionId, same.openedAt.toString(), same.outcome.state === "awarded" ? same.outcome.winning?.rate ?? null : null, same.floor?.rate ?? null,
        ]);
      }
      expect([...states].sort()).toEqual(["awarded", "failed", "undetermined"]);

      // 품목으로 거르면 그 품목의 회차와 수만 온다.
      const meats = await read({ itemFilter: { kind: "atoms", atoms: ["육류"], unknown: false } });
      expect(meats.rounds.map((round) => round.auctionId)).toEqual(["8201", "8208"]);
      expect(meats.meta.sampleCount).toBe(2);
    });
  }, 180_000);

  test("상한보다 회차가 많으면 최근 회차부터 싣고 전체 수를 말하며, 없는 기관은 null이다", async () => {
    await schoolDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleOrganizationRoundHistoryReader(drizzle({ client: api }));
      const query = { ...input(), openedBefore: NOW.subtract({ minutes: 20 }), limit: 3 };
      const cut = await reader.readHistory(query);
      expect(cut?.rounds.map((round) => round.auctionAttemptId)).toEqual([8200n, 8201n, 8202n]);
      expect(cut?.sampleCount).toBe(10);
      expect(await reader.readHistory({ ...query, organizationId: 999_999n })).toBeNull();
    });
  }, 180_000);

  test("내가 넣은 값은 장부의 내 값과 같고, 같은 업체의 두 사업장은 같은 값을, 이어지지 않은 사업장은 모름을 받는다", async () => {
    await schoolDatabase.withDatabase(async ({ api }) => {
      const snapshot = createUnitOfWork({
        transaction: (run) => drizzle({ client: api }).transaction(run, { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null) => ({
        registeredBusinessId,
        businessNumber: "9000000016",
        registeredAt: NOW,
        supplier: supplierPartyId === null ? { kind: "unobserved" as const } : { kind: "linked" as const, supplierPartyId },
        location: null,
      });
      const registered = [business(1n, 7701n), business(2n, 7702n), business(3n, 7701n), business(4n, null)];
      const businesses: RegisteredBusinessReader = {
        list: async () => registered,
        find: async () => { throw new Error("사업장 하나를 찾지 않는다"); },
      };
      const mine = new ListMyOrganizationBids(snapshot, businesses, new DrizzleOrganizationOwnBidReader(), fixedClock(NOW));
      const response = myOrganizationBidsV1ResponseSchema.parse(toMyOrganizationBidsResponse(await Effect.runPromise(mine.execute({
        workspaceId: 1n, organizationId: TARGET_ORGANIZATION_ID,
      }))));
      const bidsOf = (index: number) => response.businesses[index]!.bids.map((bid) => [bid.auctionId, bid.rate?.value ?? null]);

      expect(response.businesses.map((entry) => [entry.businessId, entry.linked, entry.sampleCount])).toEqual([
        ["1", true, 9], ["2", true, 6], ["3", true, 9], ["4", false, 0],
      ]);
      expect(bidsOf(0)).toEqual([
        ["8200", "88.2094"], ["8201", "89.0012"], ["8202", "88.1114"], ["8203", "89.1990"], ["8204", "89.1994"], ["8205", "89.1994"],
        ["8206", null], ["8208", "87.2418"], ["8209", null],
      ]);
      expect(bidsOf(2)).toEqual(bidsOf(0));
      expect(bidsOf(3)).toEqual([]);

      const facts = await snapshot.run((handle) => new DrizzleAuctionLedgerReader().findByOrganization(handle, {
        organizationId: TARGET_ORGANIZATION_ID, openedFrom: Temporal.Instant.from("2017-12-01T00:00:00Z"), openedBefore: NOW.subtract({ minutes: 20 }),
        supplierPartyIds: [7701n, 7702n], withWinner: false,
      }));
      for (const [index, party] of [7701n, 7702n].entries()) {
        const ledger = facts.filter((fact) => fact.supplierPartyId === party)
          .map((fact) => ledgerRow(fact, 1n, { state: "none", reason: "outside-pass" }))
          .filter((row) => row.own !== null)
          .map((row) => [row.auctionAttemptId.toString(), row.own?.value?.rate ?? null]);
        expect(bidsOf(index)).toEqual(ledger.reverse());
      }
    });
  }, 180_000);

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await schoolDatabase.expectOwnedContainersCleanedUp();
  });
});
