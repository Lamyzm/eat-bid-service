// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 개찰 시각·eaT 낙찰 결정·2018년 회차·확장 관측을 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 결과 기간 집계의 회차 사실 SQL(`resultFactsQuery`)이 결과 장부 SQL(`rosterFactsQuery`)과 같은 줄·같은
// 결과 말을 내는지, 그래서 같은 달이면 기간 집계의 숫자가 결과 장부 결과 칩과 같은지(#1174), 달 구간을 좁혀도 같은 달의 숫자가 같은지(#1223).
// 낙찰 결정이 관측된 회차는 기간 집계가 명단을 훑지 않으므로 결정이 있는 회차와 없는 회차를 함께 둔다.
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { myResultAuctionsV1ResponseSchema, myResultPeriodsV1ResponseSchema } from "@eatbid/contracts";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { ledgerResultOf } from "../modules/procurement/application/auction-ledger-row";
import { GetMyResultPeriods } from "../modules/procurement/application/get-my-result-periods";
import { GetMyAuctionLedger } from "../modules/procurement/application/my-auction-ledger";
import { myAuctionLedgerResultOf } from "../modules/procurement/application/my-auction-ledger-result";
import { MyResultTallyReader, resultWindow } from "../modules/procurement/application/my-result-tallies";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleLearnedPickReader } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleMyAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { DrizzleReplayValueReader } from "../modules/procurement/infrastructure/drizzle/drizzle-replay-value-reader";
import { DrizzleResultPeriodReader } from "../modules/procurement/infrastructure/drizzle/drizzle-result-period-reader";
import { DrizzleValueCheckScoreReader } from "../modules/procurement/infrastructure/drizzle/drizzle-value-check-score-reader";
import { toMyResultPeriodsResponse } from "../modules/procurement/presentation/http/my-result-periods.presenter";
import { ListMyResultAuctions } from "../modules/procurement/result-auctions/application/list-my-result-auctions";
import { DrizzleResultAuctionLabelReader } from "../modules/procurement/result-auctions/infrastructure/drizzle/drizzle-result-auction-label-reader";
import { toMyResultAuctionsResponse } from "../modules/procurement/result-auctions/presentation/http/my-result-auctions.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid, TARGET_ORGANIZATION_ID } from "../../fixtures/own-bid.fixture";
import { AccountReplayValues } from "../modules/procurement/shared/value-split/application/account-replay-values";

/** 2026-09-20 12:00 KST다. 9월 회차는 모두 지금 앞에 개찰했다. */
const NOW = Temporal.Instant.from("2026-09-20T03:00:00Z");
const sha = (character: string) => character.repeat(64);

/**
 * - 요약 개찰 시각을 명단과 맞춘다(픽스처 요약은 개찰 시각이 비어 장부 창 밖이다).
 * - 8104는 eaT 낙찰 결정이 내 업체다(명단 하한 위 최저로는 가릴 수 없는 승계 낙찰 꼴). 다른 업체(7702)의 하한 위 투찰 90.500을 더해 장부 SQL은
 *   하한 위 최저 90.500·1곳을, 기간 집계 SQL은 명단을 훑지 않아 빈 값을 낸다 — 판정이 결정을 먼저 쓰는 동안에만 둘이 같은 결과(낙찰)다.
 *   8106은 결정이 다른 업체다.
 * - 8301은 2018-03 회차다. 결정이 없고 하한 위가 내 업체 하나뿐이며 단독입찰 허용(001)이라 내 낙찰이다 — 명단 훑기와 단독입찰 읽기를 탄다.
 */
const periodSeed = `
  update mart.org_round_summary set opened_at = revision.opened_at
    from core.auction_revision revision
   where mart.org_round_summary.build_id = ${ACTIVE_BUILD_ID}
     and revision.auction_revision_id = mart.org_round_summary.auction_revision_id
     and mart.org_round_summary.auction_attempt_id in (8101, 8104, 8105, 8106, 8108, 8109);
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
  insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id)
  overriding system value
  values (8301, 'eat', 'external-8301');
  insert into ingest.raw_observation
    (observation_id, run_id, request_unit_id, source, endpoint, request_params, fetched_at, http_status, content_sha256)
  overriding system value
  values (6301, '00000000-0000-0000-0000-000000000040', 1401, 'eat', '/bid-detail', '{}', '2018-03-05T06:00:00Z', 200, '${sha("c")}');
  insert into ingest.normalized_record
    (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload, parser_version, normalized_at)
  overriding system value
  values (5301, 6301, 'auction.v2', 'external-8301', '{}', 'eat-v3', '2018-03-05T06:01:00Z');
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id,
     content_sha256, display_bid_no, source_status, title, announced_at, deadline_at,
     opened_at, base_amount, planned_amount, currency, roster_submission_count, source_roster_size, lineage_observed)
  overriding system value
  values (9301, 8301, 5301, 6301, '${sha("8")}', null, 'CLOSED', '2018년 공고',
    '2018-03-01T00:00:00Z', null, '2018-03-05T05:00:00Z', 500000.00, 495000.00, 'KRW', 2, 2, true);
  insert into core.auction_organization (auction_revision_id, organization_id, role)
  values (9301, ${TARGET_ORGANIZATION_ID}, 'purchaser');
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
     source_supplier_account_id, supplier_party_id, submitted_at, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values (9301, 8301, '2018-03-05T05:00:00Z', 0, 7801, 7701, null, 450000.00, 450000.00, 'KRW', 90.500, 1, 7201, 6301),
    (9301, 8301, '2018-03-05T05:00:00Z', 1, 7802, 7702, null, 440000.00, 440000.00, 'KRW', 89.000, 2, 7201, 6301);
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (7600, 'eat:solo-bid-method', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (7601, 7600, '001');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9301, 7601, 'solo_bid_method');
  insert into mart.org_round_summary
    (build_id, auction_attempt_id, auction_revision_id, organization_id, announced_at, opened_at,
     floor_rate, base_amount, planned_amount, currency, lineage_status)
  values (${ACTIVE_BUILD_ID}, 8301, 9301, ${TARGET_ORGANIZATION_ID}, '2018-03-01T00:00:00Z', '2018-03-05T05:00:00Z',
    90.000, 500000.00, 495000.00, 'KRW', 'observed');
`;

const periodDatabase = disposableDatabase({
  task: "issue1174-result-periods",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(periodSeed); } }),
});

describe("결과 기간 집계 PostgreSQL 읽기", () => {
  test("기간 집계 SQL이 결과 장부 SQL과 같은 줄·같은 결과 말을 내고 같은 달이면 결과 칩과 같은 숫자다", async () => {
    await periodDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "periods-1174", workspaceName: "기간 워크스페이스" });
      const mine = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (mine.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
      const businessId = mine.business.registeredBusinessId;
      // 8104 관측은 명단 줄과 같은 (공고, 사업장)이라 한 줄로 접힌다.
      await owner`
        insert into app.business_eat_observation
          (workspace_id, registered_business_id, auction_attempt_id, bid_able, submitted_amount, first_observed_at, last_observed_at)
        values (${workspace.workspaceId}, ${businessId}, 8104, true, 43120180.00, '2026-09-07T00:00:00Z', '2026-09-07T00:00:00Z')`;

      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const clock = fixedClock(NOW);
      const ledgerRows = new DrizzleMyAuctionLedgerReader();
      const results = new DrizzleResultPeriodReader();
      const replay = new DrizzleReplayValueReader(database, new DrizzleValueCheckScoreReader(database));

      // 두 SQL이 같은 (공고, 업체)를 같은 결과 말로 낸다 — 결정이 있는 회차(명단을 훑지 않음)와 없는 회차를 함께 본다.
      const window = resultWindow({ fromMonth: kstMonth("2017-12"), throughMonth: kstMonth("2026-09") }, NOW);
      const input = { ...window, supplierPartyIds: [MY_SUPPLIER_PARTY_ID] };
      const [ledgerFacts, resultFacts] = await snapshot.run(async (handle) =>
        [await ledgerRows.findRosterFacts(handle, input), await results.findRosterResultFacts(handle, input)] as const);
      const label = (fact: Parameters<typeof ledgerResultOf>[0] & { auctionAttemptId: bigint }) =>
        `${fact.auctionAttemptId}:${myAuctionLedgerResultOf(ledgerResultOf(fact), fact.rosterObserved)}`;
      expect(resultFacts.map(label).sort()).toEqual(ledgerFacts.map(label).sort());
      // 결정 회차는 장부 SQL만 명단을 훑는다. 두 SQL의 재료가 실제로 달라야 위 비교가 "판정이 결정을 먼저 쓴다"에 기대는지 지킨다.
      const decidedRound = (facts: readonly { auctionAttemptId: bigint; lowestValidRate: string | null }[]) =>
        facts.find((fact) => fact.auctionAttemptId === 8104n)?.lowestValidRate ?? null;
      expect([decidedRound(ledgerFacts), decidedRound(resultFacts)]).toEqual(["90.500", null]);
      expect(resultFacts.map(label).sort()).toEqual([
        "8101:below-floor", "8104:won", "8105:failed", "8106:below-floor", "8108:failed", "8109:failed", "8301:won",
      ]);

      // 두 SQL은 같은 줄의 금액을 읽는다(#1604) — 내가 넣은 금액, 결정이 가리키는 명단 줄의 금액, 결정이 없는 회차의 하한 위 최저 금액.
      const amounts = (facts: typeof resultFacts) => facts.map((fact) => [
        fact.auctionAttemptId,
        [fact.ownLowestAmount, fact.awardDecision?.awardedAmount, fact.awardDecision === null ? fact.lowestValidAmount : null].map((money) => String(money?.amount)),
      ] as const).sort(([left], [right]) => Number(left - right));
      expect(amounts(resultFacts)).toEqual(amounts(ledgerFacts));
      const amountsOf = new Map(amounts(resultFacts));
      expect(amountsOf.get(8104n)).toEqual(["43120180.00", "43120180.00", "undefined"]);
      expect(amountsOf.get(8301n)).toEqual(["450000.00", "undefined", "450000.00"]);
      // 낙찰 줄은 공고마다 한 번만 찾는다. 두 업체가 함께 넣은 8104에서 두 줄 모두 그 금액을 받는다.
      const both = { ...window, supplierPartyIds: [MY_SUPPLIER_PARTY_ID, 7702n] };
      const shared = (facts: Parameters<typeof amounts>[0]) => facts.filter((fact) => fact.auctionAttemptId === 8104n)
        .map((fact) => `${fact.supplierPartyId}:${fact.awardDecision?.awardedAmount?.amount}`).sort();
      const [sharedLedger, sharedResult] = await snapshot.run(async (handle) =>
        [await ledgerRows.findRosterFacts(handle, both), await results.findRosterResultFacts(handle, both)] as const);
      // 결정이 없는 8301에서는 하한 위 최저와 업체 수도 두 줄 모두 받아야 결과 말이 장부와 같다.
      expect(sharedResult.map(label).sort()).toEqual(sharedLedger.map(label).sort());
      expect(sharedResult.filter((fact) => fact.auctionAttemptId === 8301n)).toHaveLength(2);
      expect([shared(sharedLedger), shared(sharedResult)]).toEqual(Array.from({ length: 2 }, () => [`${MY_SUPPLIER_PARTY_ID}:43120180.00`, "7702:43120180.00"]));

      // 공고를 고르면 구간 전체를 읽은 줄 가운데 그 공고의 줄만 같은 값으로 온다(#1451). 명단을 훑는 회차(8301)와 결정 회차(8104)를 함께 고른다.
      for (const auctionAttemptIds of [[8104n, 8301n], [8105n], [9999n], []]) {
        const chosen = await snapshot.run((handle) => results.findRosterResultFacts(handle, { ...input, auctionAttemptIds }));
        expect(chosen).toEqual(resultFacts.filter((fact) => auctionAttemptIds.includes(fact.auctionAttemptId)));
      }

      const periods = new GetMyResultPeriods(snapshot, new MyResultTallyReader(
        new DrizzleRegisteredBusinessReader(), new DrizzleAuctionLedgerReader(), ledgerRows, results, new AccountReplayValues(replay),
      ), ledgerRows, clock);
      const response = myResultPeriodsV1ResponseSchema.parse(toMyResultPeriodsResponse(await Effect.runPromise(
        periods.execute({ workspaceId: workspace.workspaceId, businessIds: null }),
      )));
      expect([response.fromMonth, response.throughMonth, response.months.length]).toEqual(["2017-12", "2026-09", 106]);
      expect(response.meta.roundSummaryBuildId).toBe(ACTIVE_BUILD_ID.toString());

      const ledger = new GetMyAuctionLedger(snapshot, new DrizzleRegisteredBusinessReader(), new DrizzleAuctionLedgerReader(), ledgerRows,
        new DrizzleLearnedPickReader(database), clock, new AccountReplayValues(replay));
      for (const month of ["2018-03", "2026-09"]) {
        const page = await Effect.runPromise(ledger.execute({
          workspaceId: workspace.workspaceId,
          query: { month: kstMonth(month), businessIds: null, result: null, searchText: null, cursor: null, includeBeforeOpening: false, includeBeforePass: false, includeOpeningDay: false },
        }));
        const figures = response.months.find((row) => row.month === month)?.figures;
        const { replay: _replay, entered, ...counted } = figures!;
        expect({ total: entered, ...counted }).toEqual(page.summary);
      }
      expect(response.years.find((year) => year.fromMonth === "2018-01")?.figures).toMatchObject({ entered: 1, won: 1 });
      expect(response.total.figures).toMatchObject({ entered: 7, won: 2, belowFloor: 2, failed: 3, replay: { kind: "none" } });
      expect(response.businesses).toEqual([expect.objectContaining({ businessId: businessId.toString(), linked: true })]);

      // 구간을 좁혀도 같은 달의 숫자는 전부 셀 때와 같다(#1223). 2018년은 명단을 훑는 회차(8301), 2026-08~09는 결정 회차(8104)와 그
      // 확장 관측 줄을 담는다.
      const ranged = async (fromMonth: string, throughMonth: string) => myResultPeriodsV1ResponseSchema.parse(toMyResultPeriodsResponse(
        await Effect.runPromise(periods.execute({
          workspaceId: workspace.workspaceId,
          businessIds: null,
          range: { fromMonth: kstMonth(fromMonth), throughMonth: kstMonth(throughMonth) },
        })),
      ));
      for (const [fromMonth, throughMonth] of [["2018-01", "2018-12"], ["2026-08", "2026-09"]] as const) {
        const read = await ranged(fromMonth, throughMonth);
        const inRange = <Row extends { readonly month: string }>(rows: readonly Row[]) =>
          rows.filter((row) => row.month >= fromMonth && row.month <= throughMonth);
        expect([read.fromMonth, read.throughMonth]).toEqual([fromMonth, throughMonth]);
        expect(read.months).toEqual(inRange(response.months));
        expect(read.businesses.map((row) => row.months)).toEqual(response.businesses.map((row) => inRange(row.months)));
        expect(read.reports).toEqual(inRange(response.reports));
      }
      // 한 해를 고르면 해와 구간 전체가 전부 셀 때의 그 해다.
      const year2018 = await ranged("2018-01", "2018-12");
      expect(year2018.years).toEqual(response.years.filter((year) => year.fromMonth === "2018-01"));
      expect(year2018.total).toEqual(year2018.years[0]!);

      // 덧붙일 칸(#1244)은 같은 SQL 재료에서 나와 공개 계약을 통과한다. 가장 가까운 공고의 기관은 장부 SQL로 읽는다.
      const extras = myResultPeriodsV1ResponseSchema.parse(toMyResultPeriodsResponse(await Effect.runPromise(periods.execute({
        workspaceId: workspace.workspaceId,
        businessIds: null,
        include: { wonAmount: true, nearMiss: true, points: true, pointMethods: true, comparedWon: false },
      }))));
      expect(extras.months).toHaveLength(response.months.length);
      expect(extras.points?.total).toBe(response.total.figures.entered);
      expect(extras.total.figures.wonAmount).toBeDefined();

      // 결과 공고 목록은 같은 칸을 공고 한 줄로 편다 — 공고 단위 건수가 기간 집계와 같고 줄 수가 넣은 공고 수다.
      const list = new ListMyResultAuctions(snapshot, new MyResultTallyReader(
        new DrizzleRegisteredBusinessReader(), new DrizzleAuctionLedgerReader(), ledgerRows, results, new AccountReplayValues(replay),
      ), ledgerRows, new DrizzleResultAuctionLabelReader(), clock);
      const listed = myResultAuctionsV1ResponseSchema.parse(toMyResultAuctionsResponse(await Effect.runPromise(list.execute({
        workspaceId: workspace.workspaceId,
        businessIds: null,
        range: { fromMonth: null, throughMonth: null },
        result: null,
        compare: null,
        search: null,
        cursor: null,
        ids: null,
        withCounts: true,
      })), { withTitle: true }));
      const { replay: _totalReplay, entered: totalEntered, ...totalCounts } = response.total.figures;
      expect(listed.counts).toEqual({ total: totalEntered, ...totalCounts });
      expect(listed.rows).toHaveLength(totalEntered);
      expect(listed.rows.every((row) => row.title !== undefined)).toBe(true);
      expect(listed.rows.map((row) => row.openedAt)).toEqual([...listed.rows.map((row) => row.openedAt)].sort().reverse());
      const schoolLabel = listed.rows.find((row) => row.organization.label !== null)?.organization.label;
      if (schoolLabel !== null && schoolLabel !== undefined) {
        const found = await Effect.runPromise(list.execute({
          workspaceId: workspace.workspaceId, businessIds: null, range: { fromMonth: null, throughMonth: null },
          result: null, compare: null, search: schoolLabel, cursor: null, ids: null, withCounts: false,
        }));
        expect(found.rows.length).toBeGreaterThan(0);
        expect(found.rows.every((row) => row.organizationLabel === schoolLabel)).toBe(true);
      }
    });
  }, 240_000);
});
