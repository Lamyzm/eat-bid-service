// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 9월 회차 위에 개찰 시각·eaT 낙찰 결정·결과가 처음 실린 시각을 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 홈 줄 SQL(`homeRosterFactsQuery`)이 결과 장부 SQL과 같은 줄·같은 결과 말을 내고, 순위·명단 줄 수·결과가
// 처음 실린 시각·품목·낙찰 업체·하한을 읽는지, 그리고 홈 이번 달 숫자가 같은 달 결과 화면 기간 집계와 같은지(#1178, #1240).
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { myHomeV2ResponseSchema, myResultPeriodsV1ResponseSchema } from "@eatbid/contracts";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleReadinessReader } from "../modules/account/infrastructure/drizzle/drizzle-readiness-reader";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { DrizzleResultSeenCursorStore } from "../modules/account/infrastructure/drizzle/drizzle-result-seen-cursor-store";
import { ledgerResultOf, roundWinnerOf } from "../modules/procurement/application/auction-ledger-row";
import { GetMyHome } from "../modules/procurement/application/get-my-home";
import { GetMyResultPeriods } from "../modules/procurement/application/get-my-result-periods";
import { GetMyValueMethodWins } from "../modules/procurement/application/get-my-value-method-wins";
import { GetMyWinnerRanking } from "../modules/procurement/application/get-my-winner-ranking";
import { myAuctionLedgerResultOf } from "../modules/procurement/application/my-auction-ledger-result";
import { MyResultTallyReader } from "../modules/procurement/application/my-result-tallies";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleMyAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { DrizzleMyHomeReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-home-reader";
import { DrizzleReplayValueReader } from "../modules/procurement/infrastructure/drizzle/drizzle-replay-value-reader";
import { DrizzleResultPeriodReader } from "../modules/procurement/infrastructure/drizzle/drizzle-result-period-reader";
import { DrizzleSupplierPartyLabelReader } from "../modules/procurement/infrastructure/drizzle/drizzle-supplier-party-label-reader";
import { DrizzleValueCheckScoreReader } from "../modules/procurement/infrastructure/drizzle/drizzle-value-check-score-reader";
import { toMyHomeResponse } from "../modules/procurement/presentation/http/my-home.presenter";
import { toMyResultPeriodsResponse } from "../modules/procurement/presentation/http/my-result-periods.presenter";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid } from "../../fixtures/own-bid.fixture";
import { AccountReplayValues } from "../modules/procurement/shared/value-split/application/account-replay-values";

/** 2026-10-05 12:00 KST다. 놓쳤지만 eatbid면 낙찰은 2025-11~2026-10이라 픽스처의 9월 회차가 모두 들어간다. */
const NOW = Temporal.Instant.from("2026-10-05T03:00:00Z");

/**
 * - 요약 개찰 시각을 명단과 맞춘다(픽스처 요약은 개찰 시각이 비어 장부 창 밖이다).
 * - 8104는 eaT 낙찰 결정이 내 업체다. 다른 업체(7702)의 하한 위 투찰을 더해 장부 SQL은 명단을 훑고 홈 SQL은 결정 회차라 훑지 않는다 — 판정이
 *   결정을 먼저 쓰는 동안에만 둘이 같은 결과(낙찰)다. 8106은 결정이 다른 업체다.
 * - 8101은 결과가 처음 실린 시각을 갖는다.
 * - 마감 시각은 8101이 개정본마다 다르고(나중 관측이 하루 늦다), 8104는 하나, 8105는 관측하지 못했다(#1546).
 * - 공고지역 시도는 8101·8104·8105가 경남(48), 8106이 부산(26)이고 나머지는 번역하지 못했다(#1182).
 */
const homeSeed = `
  update mart.org_round_summary set opened_at = revision.opened_at
    from core.auction_revision revision
   where mart.org_round_summary.build_id = ${ACTIVE_BUILD_ID}
     and revision.auction_revision_id = mart.org_round_summary.auction_revision_id
     and mart.org_round_summary.auction_attempt_id in (8101, 8104, 8105, 8106, 8108, 8109);
  update mart.org_round_summary set result_visible_at = '2026-09-05T06:00:00Z'
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  insert into core.code_scheme (namespace, owner, version_policy, valid_time_policy) values ('eat:auction-location-sido', 'eat', 'immutable', 'open')
    on conflict (namespace) do nothing;
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value
  select sido.id, scheme.code_scheme_id, sido.code
    from core.code_scheme scheme cross join (values (98001, '48'), (98002, '26')) sido (id, code)
   where scheme.namespace = 'eat:auction-location-sido';
  update mart.org_round_summary set region_sido_code_value_id = case when auction_attempt_id = 8106 then 98002 else 98001 end
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id in (8101, 8104, 8105, 8106);
  update core.auction_revision set deadline_at = case auction_revision_id
      when 9101 then '2026-09-04T04:00:00Z'::timestamptz when 9111 then '2026-09-05T04:00:00Z'::timestamptz else '2026-09-08T04:00:00Z'::timestamptz end
   where auction_revision_id in (9101, 9111, 9104);
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
     source_supplier_account_id, supplier_party_id, submitted_at, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values (9104, 8104, '2026-09-08T05:00:00Z', 2, 7802, 7702, null, 45250000.00, 45250000.00, 'KRW', 90.500, 3, 7201, 6104),
    -- 낙찰 결정은 둘째 줄을 가리킨다. 내 줄 둘은 투찰률이 같고 금액이 다르다.
    (9106, 8106, '2026-09-10T05:00:00Z', 1, 7802, 7702, null, 10000000043768.00, 45250003.00, 'KRW', 90.500, 2, 7201, 6106),
    (9106, 8106, '2026-09-10T05:00:00Z', 2, 7801, 7701, null, 43120179.00, 43120179.00, 'KRW', 89.001, 3, 7201, 6106);
  insert into core.award_decision
    (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id,
     awarded_at, awarded_amount, currency, awarded_rate, runner_up_rate, source_status_code_value_id, observation_id)
  values (9104, 8104, 0, 7801, 7701, null, 43120180.00, 'KRW', 89.001, null, 7202, 6104),
    (9106, 8106, 1, 7802, 7702, null, 10000000043768.00, 'KRW', 90.500, null, 7202, 6106);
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
      const ledgerRows = new DrizzleMyAuctionLedgerReader();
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
        // 금액도 두 SQL이 명단의 같은 줄에서 읽는다.
        expect([fact.ownLowestAmount?.amount, fact.awardDecision?.awardedAmount?.amount]).toEqual([ledger.ownLowestAmount?.amount, ledger.awardDecision?.awardedAmount?.amount]);
      }
      expect(homeFacts.find((fact) => fact.auctionAttemptId === 8106n)).toMatchObject({
        ownLowestAmount: { amount: "43120179.00" }, awardDecision: { awardedAmount: { amount: "45250003.00" } },
      });
      // 두 업체가 함께 넣은 공고는 두 줄 모두 같은 낙찰 금액을 받는다.
      const both = await snapshot.run((handle) => homeRows.findRosterFacts(handle, { ...input, supplierPartyIds: [MY_SUPPLIER_PARTY_ID, 7702n] }));
      expect(both.filter((fact) => fact.auctionAttemptId === 8106n).map((fact) => String(fact.awardDecision?.awardedAmount?.amount))).toEqual(["45250003.00", "45250003.00"]);
      expect(homeFacts.find((fact) => fact.auctionAttemptId === 8104n)?.ownRank).not.toBeNull();
      // 낙찰 업체는 eaT 낙찰 결정의 업체다. 8106은 다른 업체(7702)가 결정됐다.
      expect(homeFacts.find((fact) => fact.auctionAttemptId === 8104n)?.winner?.supplierPartyId).toBe(7701n);
      expect(homeFacts.find((fact) => fact.auctionAttemptId === 8106n)?.winner?.supplierPartyId).toBe(7702n);
      expect(homeFacts.find((fact) => fact.auctionAttemptId === 8101n)?.resultVisibleAt?.toString()).toBe("2026-09-05T06:00:00Z");

      const tallies = new MyResultTallyReader(new DrizzleRegisteredBusinessReader(), new DrizzleAuctionLedgerReader(), ledgerRows, new DrizzleResultPeriodReader(), new AccountReplayValues(replay));
      const home = new GetMyHome(snapshot, tallies, new DrizzleRegisteredBusinessReader(), new DrizzleAuctionLedgerReader(), homeRows, ledgerRows, new AccountReplayValues(replay),
        new DrizzleResultSeenCursorStore(database as unknown as AccountDatabase), new DrizzleReadinessReader(database as unknown as AccountDatabase), clock);
      const response = myHomeV2ResponseSchema.parse(toMyHomeResponse(await Effect.runPromise(
        home.execute({ workspaceId: workspace.workspaceId, principalId, businessIds: null, includeRegion: true }),
      )));
      const periods = myResultPeriodsV1ResponseSchema.parse(toMyResultPeriodsResponse(await Effect.runPromise(
        new GetMyResultPeriods(snapshot, tallies, ledgerRows, clock).execute({ workspaceId: workspace.workspaceId, businessIds: null, daysOfMonth: kstMonth("2026-09") }),
      )));

      // 넣은 공고 여섯 가운데 시도를 읽은 공고는 넷이고, 경남이 셋으로 가장 많다.
      expect(response.region).toEqual({
        sido: { codeValueId: "98001", code: "48", scheme: "eat:auction-location-sido", label: null }, auctionCount: 3, countedAuctions: 4,
      });
      // 두 업체가 함께 넣은 공고(8101·8104)와 한 업체가 두 줄을 낸 공고(8101)도 한 건이다. 창 밖의 공고는 세지 않고, 수가 같으면 코드값 id가 작은 쪽이다.
      const topSido = (from: string, before: string, supplierPartyIds: readonly bigint[] = [MY_SUPPLIER_PARTY_ID, 7702n]) => snapshot.run((handle) =>
        homeRows.findTopSido(handle, { openedFrom: Temporal.Instant.from(from), openedBefore: Temporal.Instant.from(before), supplierPartyIds }));
      expect(await topSido("2026-09-01T00:00:00Z", "2026-10-01T00:00:00Z")).toEqual({ sidoId: 98001n, auctionCount: 3, countedAuctions: 4 });
      expect(await topSido("2026-09-09T00:00:00Z", "2026-10-01T00:00:00Z")).toEqual({ sidoId: 98001n, auctionCount: 1, countedAuctions: 2 });
      expect(await topSido("2026-09-10T00:00:00Z", "2026-10-01T00:00:00Z")).toEqual({ sidoId: 98002n, auctionCount: 1, countedAuctions: 1 });
      expect(await topSido("2026-09-20T00:00:00Z", "2026-10-01T00:00:00Z")).toBeNull();
      // 업체 하나만 고르면 그 업체가 넣은 공고(8101·8104·8106)만 센다.
      expect(await topSido("2026-09-01T00:00:00Z", "2026-10-01T00:00:00Z", [7702n])).toEqual({ sidoId: 98001n, auctionCount: 2, countedAuctions: 3 });
      // 마감 시각은 가장 나중 관측의 개정본에서 읽는다. 재입찰 전의 옛 개정본을 읽으면 이미 지난 시각을 마감이라고 한다. 관측하지 못한 공고와 없는 공고는 빠진다.
      expect(await snapshot.run((handle) => homeRows.findClosings(handle, [8101n, 8104n, 8105n, 1n]))).toEqual(new Map([
        [8101n, Temporal.Instant.from("2026-09-05T04:00:00Z")],
        [8104n, Temporal.Instant.from("2026-09-08T04:00:00Z")],
      ]));
      // 손으로 다시 센 9월: 8104 낙찰(결정), 8101·8106 하한 미달, 8105·8108·8109 유찰. 재생 성적 build가 없어 eatbid 값은 없음이다.
      const september = periods.months.find((row) => row.month === "2026-09")!.figures;
      expect(september).toEqual({ entered: 6, won: 1, aboveFloor: 0, belowFloor: 2, failed: 3, unknown: 0, rosterPending: 0, replay: { kind: "none" } });
      // 날짜별 숫자를 더하면 그 달 숫자다 — 홈 `이번 달 낙찰`의 날짜 머리를 지난달로 넘길 때 같은 셈이다.
      const days = periods.daysOfMonth?.days ?? [];
      expect(days.reduce((sum, day) => sum + day.figures.entered, 0)).toBe(6);
      expect(days.reduce((sum, day) => sum + day.figures.won, 0)).toBe(1);
      // 10월은 아직 개찰한 공고가 없어 홈 이번 달 칸이 비고, 결과 화면 10월도 0건이다.
      expect(response.thisMonth).toEqual({ kind: "empty", month: "2026-10" });
      expect(periods.months.find((row) => row.month === "2026-10")!.figures.entered).toBe(0);
      // 홈 줄의 하한은 장부 SQL이 읽은 하한율·예정가격에서 옮긴다.
      const floored = homeFacts.find((fact) => fact.auctionAttemptId === 8104n)!;
      expect(floored.floorRate).not.toBeNull();
      expect(response.replayWins).toEqual({ kind: "no-replay", fromMonth: "2025-11", throughMonth: "2026-10" });
      // 확장 관측이 없는 계정이라 사업장은 연결 전이다.
      expect(response.businesses.map((business) => business.extensionConnectedAt)).toEqual([null]);
      // 한 번도 확인하지 않은 사람이고 오늘 나온 결과가 없어 개찰 없는 날이다.
      expect(response.situation).toEqual({ kind: "no-opening" });
      expect(response.basis.roundSummaryBuildId).toBe(ACTIVE_BUILD_ID.toString());

      // 낙찰 업체 순위(#1242): 결과 기간 SQL의 낙찰 업체 후보가 장부 SQL의 `winnerParty`와 같은 규칙인지 본다. 장부 줄에서 공고마다 낙찰
      // 업체를 손으로 세어 순위의 수와 맞춘다 — 9월 회차가 모두 기본 구간(2025-11~2026-10) 안이다.
      const ranking = new GetMyWinnerRanking(snapshot, tallies, new DrizzleRegisteredBusinessReader(), ledgerRows, new DrizzleSupplierPartyLabelReader(), clock);
      const ranked = await Effect.runPromise(ranking.execute({
        workspaceId: workspace.workspaceId, businessIds: null, range: { fromMonth: null, throughMonth: null }, includeCumulative: true, winnerId: 7702n,
      }));
      const expected = new Map<bigint, number>();
      const ledgerWinners = new Map(ledgerFacts.map((fact) => [fact.auctionAttemptId, roundWinnerOf(fact, ledgerResultOf(fact).outcome)?.supplierPartyId ?? null]));
      for (const winner of ledgerWinners.values()) if (winner !== null) expected.set(winner, (expected.get(winner) ?? 0) + 1);
      expect(new Map(ranked.top.map((rank) => [rank.supplierPartyId, rank.auctionCount]))).toEqual(expected);
      expect(ranked.entered).toBe(ledgerWinners.size);
      // 8104는 내 업체(7701)가, 8106은 7702가 eaT 결정으로 낙찰했다. 내 업체는 내 사업장으로 표시하고, 이름은 장부 SQL과 같은 관측 라벨이다
      // (픽스처의 7702 투찰에는 이름 관측이 없어 둘 다 null이다).
      expect(ranked.top.find((rank) => rank.supplierPartyId === MY_SUPPLIER_PARTY_ID)?.registeredBusinessId).toBe(mine.business.registeredBusinessId);
      expect(ranked.top.find((rank) => rank.supplierPartyId === 7702n)?.label)
        .toBe(ledgerFacts.find((fact) => fact.auctionAttemptId === 8106n)?.winnerParty?.label ?? null);
      expect(ranked.cumulative?.months.at(-1)?.top.map((rank) => rank.supplierPartyId)).toEqual(ranked.top.slice(0, 10).map((rank) => rank.supplierPartyId));
      // 고른 업체(7702)의 공고는 그 업체가 딴 공고만 장부 SQL로 읽는다.
      expect(ranked.winner?.auctions.map((auction) => auction.auctionAttemptId)).toEqual([8106n]);
      expect(ranked.winner?.auctions[0]?.mine.map((row) => row.result)).toEqual(["below-floor"]);

      // 값 방식 집계(#1241): 재생 성적 build가 없는 픽스처라 방식 넷 모두 견준 공고가 없고(0건이 아니라 null), 놓친 공고도 없다.
      const methodWins = await Effect.runPromise(new GetMyValueMethodWins(snapshot, tallies, ledgerRows, clock).execute({
        workspaceId: workspace.workspaceId, businessIds: null, range: { fromMonth: null, throughMonth: null }, missedMethod: "selected", cursor: null,
      }));
      expect(methodWins.methods.map((row) => [row.method, row.comparison])).toEqual([["selected", null], ["k2", null], ["b0", null], ["v6", null]]);
      expect(methodWins.missed).toEqual({ method: "selected", total: 0, rows: [], nextCursor: null });
    });
  }, 240_000);
});
