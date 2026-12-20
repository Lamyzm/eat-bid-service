// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 9월 회차 위에 개찰 시각·eaT 낙찰 결정·결과가 처음 실린 시각을 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 홈 줄 SQL(`homeRosterFactsQuery`)이 결과 장부 SQL과 같은 줄·같은 결과 말을 내고, 순위·명단 줄 수·결과가
// 처음 실린 시각을 읽는지, 그리고 홈 머리 증거 숫자가 같은 기간 결과 화면 기간 집계와 같은지(#1178).
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { myHomeV1ResponseSchema, myResultPeriodsV1ResponseSchema } from "@eatbid/contracts";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { DrizzleResultSeenCursorStore } from "../modules/account/infrastructure/drizzle/drizzle-result-seen-cursor-store";
import { ledgerResultOf } from "../modules/procurement/application/auction-ledger-row";
import { GetMyHome } from "../modules/procurement/application/get-my-home";
import { GetMyResultPeriods } from "../modules/procurement/application/get-my-result-periods";
import { myAuctionLedgerResultOf } from "../modules/procurement/application/my-auction-ledger-result";
import { MyResultTallyReader } from "../modules/procurement/application/my-result-tallies";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleBusinessAreaReader } from "../modules/procurement/infrastructure/drizzle/drizzle-business-area-reader";
import { DrizzleMyAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { DrizzleMyHomeReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-home-reader";
import { DrizzleOpenAuctionReader } from "../modules/procurement/infrastructure/drizzle/drizzle-open-auction-reader";
import { DrizzleReplayValueReader } from "../modules/procurement/infrastructure/drizzle/drizzle-replay-value-reader";
import { DrizzleResultPeriodReader } from "../modules/procurement/infrastructure/drizzle/drizzle-result-period-reader";
import { DrizzleValueCheckScoreReader } from "../modules/procurement/infrastructure/drizzle/drizzle-value-check-score-reader";
import { toMyHomeResponse } from "../modules/procurement/presentation/http/my-home.presenter";
import { toMyResultPeriodsResponse } from "../modules/procurement/presentation/http/my-result-periods.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid } from "../../fixtures/own-bid.fixture";

/** 2026-10-05 12:00 KST다. 증거 기간은 6~9월이라 픽스처의 9월 회차가 모두 들어간다. */
const NOW = Temporal.Instant.from("2026-10-05T03:00:00Z");

/**
 * - 요약 개찰 시각을 명단과 맞춘다(픽스처 요약은 개찰 시각이 비어 장부 창 밖이다).
 * - 8104는 eaT 낙찰 결정이 내 업체다. 다른 업체(7702)의 하한 위 투찰을 더해 장부 SQL은 명단을 훑고 홈 SQL은 결정 회차라 훑지 않는다 — 판정이
 *   결정을 먼저 쓰는 동안에만 둘이 같은 결과(낙찰)다. 8106은 결정이 다른 업체다.
 * - 8101은 결과가 처음 실린 시각을 갖는다.
 */
const homeSeed = `
  update mart.org_round_summary set opened_at = revision.opened_at
    from core.auction_revision revision
   where mart.org_round_summary.build_id = ${ACTIVE_BUILD_ID}
     and revision.auction_revision_id = mart.org_round_summary.auction_revision_id
     and mart.org_round_summary.auction_attempt_id in (8101, 8104, 8105, 8106, 8108, 8109);
  update mart.org_round_summary set result_visible_at = '2026-09-05T06:00:00Z'
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
     source_supplier_account_id, supplier_party_id, submitted_at, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values (9104, 8104, '2026-09-08T05:00:00Z', 2, 7802, 7702, null, 45250000.00, 45250000.00, 'KRW', 90.500, 3, 7201, 6104);
  insert into core.award_decision
    (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id,
     awarded_at, awarded_amount, currency, awarded_rate, runner_up_rate, source_status_code_value_id, observation_id)
  values (9104, 8104, 0, 7801, 7701, null, 43120180.00, 'KRW', 89.001, null, 7202, 6104),
    (9106, 8106, 0, 7802, 7702, null, 43120181.00, 'KRW', 90.500, null, 7202, 6106);
`;

const homeDatabase = disposableDatabase({
  task: "issue1178-my-home",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(homeSeed); } }),
});

describe("홈 집계 PostgreSQL 읽기", () => {
  test("홈 줄 SQL이 결과 장부 SQL과 같은 줄·결과 말을 내고 홈 머리 숫자가 같은 기간 결과 화면 숫자와 같다", async () => {
    await homeDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "home-1178", workspaceName: "홈 워크스페이스" });
      const mine = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (mine.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");

      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const clock = fixedClock(NOW);
      const ledgerRows = new DrizzleMyAuctionLedgerReader(database);
      const homeRows = new DrizzleMyHomeReader();
      const replay = new DrizzleReplayValueReader(database, new DrizzleValueCheckScoreReader(database));

      const input = { openedFrom: Temporal.Instant.from("2026-05-31T15:00:00Z"), openedBefore: NOW, supplierPartyIds: [MY_SUPPLIER_PARTY_ID] };
      const [ledgerFacts, homeFacts] = await snapshot.run(async (handle) =>
        [await ledgerRows.findRosterFacts(handle, input), await homeRows.findRosterFacts(handle, input)] as const);
      const label = (fact: Parameters<typeof ledgerResultOf>[0] & { auctionAttemptId: bigint }) =>
        `${fact.auctionAttemptId}:${myAuctionLedgerResultOf(ledgerResultOf(fact), fact.rosterObserved)}`;
      expect(homeFacts.map(label).sort()).toEqual(ledgerFacts.map(label).sort());
      // 화면 칸은 장부 SQL과 같은 기관·제목이다. 명단 줄 수는 명단을 관측한 회차에만 있다.
      for (const fact of homeFacts) {
        const ledger = ledgerFacts.find((each) => each.auctionAttemptId === fact.auctionAttemptId)!;
        expect([fact.organizationId, fact.organizationLabel, fact.title]).toEqual([ledger.organizationId, ledger.organizationLabel, ledger.title]);
        expect(fact.rosterSize !== null).toBe(ledger.rosterObserved);
      }
      expect(homeFacts.find((fact) => fact.auctionAttemptId === 8104n)?.ownRank).not.toBeNull();
      expect(homeFacts.find((fact) => fact.auctionAttemptId === 8101n)?.resultVisibleAt?.toString()).toBe("2026-09-05T06:00:00Z");

      const tallies = new MyResultTallyReader(new DrizzleRegisteredBusinessReader(), new DrizzleAuctionLedgerReader(), ledgerRows, new DrizzleResultPeriodReader(), replay);
      const home = new GetMyHome(snapshot, tallies, new DrizzleRegisteredBusinessReader(), new DrizzleAuctionLedgerReader(), homeRows, ledgerRows, replay, new DrizzleBusinessAreaReader(database as unknown as AccountDatabase),
        new DrizzleOpenAuctionReader(database), new DrizzleResultSeenCursorStore(database as unknown as AccountDatabase), clock);
      const response = myHomeV1ResponseSchema.parse(toMyHomeResponse(await Effect.runPromise(
        home.execute({ workspaceId: workspace.workspaceId, principalId, businessIds: null }),
      )));
      const periods = myResultPeriodsV1ResponseSchema.parse(toMyResultPeriodsResponse(await Effect.runPromise(
        new GetMyResultPeriods(snapshot, tallies, clock).execute({ workspaceId: workspace.workspaceId, businessIds: null }),
      )));

      if (response.evidence.kind !== "counted" || response.monthly.kind !== "counted") throw new Error("숫자가 있어야 한다");
      expect(`${response.evidence.fromMonth}~${response.evidence.throughMonth}`).toBe("2026-06~2026-09");
      // 6~8월은 0건이라 증거 숫자는 결과 화면 9월 숫자와 같다.
      const september = periods.months.find((row) => row.month === "2026-09")!.figures;
      expect(response.evidence.figures).toEqual(september);
      for (const row of response.monthly.months) expect(row.figures).toEqual(periods.months.find((each) => each.month === row.month)!.figures);
      // 손으로 다시 센 9월: 8104 낙찰(결정), 8101·8106 하한 미달, 8105·8108·8109 유찰. 재생 성적 build가 없어 eatbid 값은 없음이다.
      expect(response.evidence.figures).toEqual({
        entered: 6, won: 1, aboveFloor: 0, belowFloor: 2, failed: 3, unknown: 0, rosterPending: 0, replay: { kind: "none" },
      });
      expect(response.replayWins).toEqual({ kind: "no-replay", fromMonth: "2026-06", throughMonth: "2026-09" });
      // 한 번도 확인하지 않은 사람이고 오늘 나온 결과가 없어 개찰 없는 날이다.
      expect(response.situation).toEqual({ kind: "no-opening" });
      expect(response.basis.roundSummaryBuildId).toBe(ACTIVE_BUILD_ID.toString());
    });
  }, 240_000);
});
