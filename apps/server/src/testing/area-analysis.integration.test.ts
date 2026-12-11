// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차를 개찰한 회차로 바꾸고 참가제한지역 코드를 붙인다.
// 여기서만 확인되는 것은 SQL이다 — 활성 요약 revision의 제한지역 정확 일치로 회차를 고르는지, 단독입찰 처리 방법을 집합 CTE로 읽어도
// 장부와 같은 결과인지, 명단 업체마다 결과를 세는지, 비운 지역을 내 업체가 가장 많이 넣은 시군구로 고르는지.
import { describe, expect, test } from "bun:test";
import { areaAnalysisV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { EligibilityAreaNotFound, GetAreaAnalysis } from "../modules/procurement/application/get-area-analysis";
import { AccountLearnedFirmReader } from "../modules/procurement/application/account-learned-firm";
import { GetAuctionLedger } from "../modules/procurement/application/get-auction-ledger";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import { DrizzleAreaAnalysisReader } from "../modules/procurement/infrastructure/drizzle/drizzle-area-analysis-reader";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleLearnedPickDesignationStore } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-designation-store";
import { DrizzleLearnedPickReader } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleNumberLinkStore } from "../modules/procurement/infrastructure/drizzle/drizzle-number-link-store";
import { toAreaAnalysisResponse } from "../modules/procurement/presentation/http/area-analysis.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid } from "../../fixtures/own-bid.fixture";

const openedSeed = `
  update mart.org_round_summary
     set opened_at = '2026-09-05T05:00:00Z', planned_amount = 990000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update mart.org_round_summary
     set opened_at = '2026-09-06T05:00:00Z', planned_amount = 990000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8102;
  update mart.org_round_summary
     set opened_at = '2026-09-07T05:00:00Z'
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8103;
`;

/**
 * 8101은 단독입찰 허용함, 8102는 허용안함이고 다른 업체(7702)가 하한 위 90.500 한 줄을 더 낸다 — 장부 통합 테스트와 같은 판이다.
 * 제한지역은 8101에 `15653 김해시`·`15000 경남/전체`, 8102에 `15653`만 붙인다. 고정되지 않은 새 해석 9111에는 붙이지 않는다.
 * 둘러보기 순위용으로 같은 시도의 다른 시군구 `15654`를 8102에만 붙인다.
 * 8103은 개찰했지만 명단 줄이 하나도 없는 회차이고 `15653`이 붙는다 — 운영 하한 90% 공고의 약 11%가 이렇다. 업체 칸이 비는 이 줄을
 * 가짜 업체 id로 채우면 양의 bigint 검사가 던져 지역 전체가 503이 됐다(#445).
 */
const areaSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (7600, 'eat:solo-bid-method', 'aT', 'source-managed', 'effective-dated'),
    (7650, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (7601, 7600, '001'), (7602, 7600, '002'), (7651, 7650, '15653'), (7652, 7650, '15000'), (7653, 7650, '15654');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9101, 7601, 'solo_bid_method'), (9111, 7601, 'solo_bid_method'), (9102, 7602, 'solo_bid_method'),
    (9101, 7651, 'eligibility_area'), (9101, 7652, 'eligibility_area'), (9102, 7651, 'eligibility_area'),
    (9103, 7651, 'eligibility_area'), (9102, 7653, 'eligibility_area');
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
     source_supplier_account_id, supplier_party_id, submitted_at, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values (9102, 8102, '2026-09-06T05:00:00Z', 2, 7802, 7702, null,
      43600000.00, 43600000.00, 'KRW', 90.500, 3, 7201, 6102);
`;

const areaDatabase = disposableDatabase({
  task: "issue313-area-analysis",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(openedSeed); } });
    await owner.unsafe(areaSeed);
  },
});

describe("심화 분석 PostgreSQL 읽기", () => {
  test("지역 공고를 장부와 같은 줄로 싣고 업체마다 결과를 세며, 비운 지역은 내가 가장 많이 넣은 시군구로 고른다", async () => {
    await areaDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "area-313", workspaceName: "심화 분석 워크스페이스" });
      const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
      const businessId = registered.business.registeredBusinessId;
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const clock = fixedClock(Temporal.Instant.from("2026-12-08T00:00:00Z"));
      const ledgerReader = new DrizzleAuctionLedgerReader();
      const useCase = new GetAreaAnalysis(snapshot, new DrizzleRegisteredBusinessReader(), ledgerReader, new DrizzleAreaAnalysisReader(), clock);
      const read = (eligibilityAreaId: bigint | null, explore = false) => Effect.runPromise(useCase.execute({
        workspaceId: workspace.workspaceId,
        registeredBusinessId: businessId,
        fromMonth: kstMonth("2026-09"),
        throughMonth: kstMonth("2026-09"),
        floorRate: bidRate(canonicalDecimal("90.000", 3)),
        eligibilityAreaId,
        explore,
      }));

      const chosen = await read(null);
      // 내 업체는 8101 하나를 넣었고 거기 붙은 둘 중 시도 전체(15000)가 아니라 시군구(15653)를 고른다.
      expect(chosen.area).toEqual({ value: { codeValueId: 7651n, code: "15653", scheme: "eat:eligibility-area", label: null }, chosenBy: "most-submitted" });
      expect(chosen.rows.map((row) => row.auctionAttemptId)).toEqual([8101n, 8102n, 8103n]);
      // 고르개 목록은 내가 넣은 8101에 붙은 두 코드뿐이다. 넣지 않은 8102만의 코드는 없고, 같은 수면 코드 id 순이다.
      expect(chosen.submittedAreas.map(({ area, submitted }) => [area.code, submitted])).toEqual([["15653", 1], ["15000", 1]]);

      // 같은 공고는 사업장별 장부와 같은 줄이다(eatbid 값 칸만 없다).
      const ledger = await Effect.runPromise(new GetAuctionLedger(snapshot, new DrizzleRegisteredBusinessReader(), ledgerReader,
        new DrizzleLearnedPickReader(database),
        new AccountLearnedFirmReader(new DrizzleRegisteredBusinessReader(), new DrizzleNumberLinkStore(), new DrizzleLearnedPickDesignationStore()),
        clock).execute({
        workspaceId: workspace.workspaceId,
        scope: { kind: "business", registeredBusinessId: businessId, fromMonth: kstMonth("2026-09"), throughMonth: kstMonth("2026-09"), withBeforePass: false },
      }));
      const { eatbid: _eatbid, ...ledgerRow } = ledger.rows[0]!;
      expect(chosen.rows[0]).toEqual(ledgerRow);

      const response = areaAnalysisV1ResponseSchema.parse(toAreaAnalysisResponse(chosen));
      expect(response.counts).toEqual({ rows: 3, awarded: 1, failed: 1, undetermined: 1 });
      // 명단 없는 8103은 업체 칸 없이 결과 모름 줄로 실린다. 업체 표에는 들어가지 않는다.
      expect(response.rows[2]).toMatchObject({ auctionId: "8103", own: null, bidderCount: 0, outcome: { state: "undetermined" } });
      // 8102는 내가 넣지 않았고, 하한 위가 다른 업체 한 곳뿐인 단독입찰 허용안함 공고라 유찰이다.
      expect(response.rows[1]).toMatchObject({ auctionId: "8102", own: null, outcome: { state: "failed" } });
      // 7702는 8101에 하한 아래 89.002(하한미달), 8102는 유찰이다. 내 업체는 8101을 땄다. 넣은 공고 많은 순이다.
      expect(response.firms).toEqual([
        { supplierPartyId: "7702", label: null, mine: false, submitted: 2, won: 0, above: 0, below: 1, failed: 1, unknown: 0 },
        { supplierPartyId: MY_SUPPLIER_PARTY_ID.toString(), label: null, mine: true, submitted: 1, won: 1, above: 0, below: 0, failed: 0, unknown: 0 },
      ]);

      // 시도 전체 코드를 고르면 그 코드가 붙은 8101만이다 — 김해시 공고로 넓히지 않는다.
      const sido = await read(7652n);
      expect(sido.area?.chosenBy).toBe("request");
      expect(sido.submittedAreas).toEqual(chosen.submittedAreas);
      expect(sido.rows.map((row) => row.auctionAttemptId)).toEqual([8101n]);

      // 다른 체계의 코드 id는 지역이 아니다.
      const failure = await Effect.runPromise(Effect.flip(useCase.execute({
        workspaceId: workspace.workspaceId,
        registeredBusinessId: businessId,
        fromMonth: kstMonth("2026-09"),
        throughMonth: kstMonth("2026-09"),
        floorRate: bidRate(canonicalDecimal("90.000", 3)),
        eligibilityAreaId: 7601n,
        explore: false,
      })));
      expect(failure).toBeInstanceOf(EligibilityAreaNotFound);

      // 둘러보기를 켜지 않으면 응답에 그 key가 없다(옛 화면 호환).
      expect(response.explore).toBeUndefined();
      expect("winner" in response.rows[0]!).toBe(false);

      // 둘러보기: 김해(15653) 3건, 15654 1건이라 경남 시군구 2곳 중 1위다. 시도 전체 코드는 순위에 들지 않는다.
      const explored = areaAnalysisV1ResponseSchema.parse(toAreaAnalysisResponse(await read(null, true)));
      expect(explored.explore?.sidoRank).toEqual({ areaCount: 2, position: 1 });
      // 지금 지역이 가장 많이 넣은 지역이라 견주기 칸은 비운다.
      expect(explored.explore?.mostSubmitted).toBeNull();
      // 명단 없는 8103은 가운데 값에 들지 않는다.
      expect(explored.explore?.participants.rosterRounds).toBe(2);
      // 픽스처는 열린 공고 스냅샷을 만들지 않는다. 없으면 빈 표다.
      expect(explored.explore?.openAuctions).toEqual({ totalCount: 0, rows: [] });
      // 줄마다 낙찰 업체를 싣는다. 내 업체가 딴 8101만 업체가 있고, 유찰·판정 불가 공고는 null이다.
      expect(explored.rows.map((row) => row.winner === null || row.winner === undefined ? row.winner : "있음")).toEqual(["있음", null, null]);
      // 업체 표는 낙찰 업체만이다 — 낙찰 0건인 7702는 빠지고 내 줄이 맨 앞이다.
      expect(explored.firms.map((firm) => [firm.supplierPartyId, firm.mine])).toEqual([[MY_SUPPLIER_PARTY_ID.toString(), true]]);

      // 다른 시군구를 보면 2위이고, 견주기 칸은 가장 많이 넣은 김해의 수다. SQL로 센 가운데 값이 줄에서 센 것과 같다.
      const other = areaAnalysisV1ResponseSchema.parse(toAreaAnalysisResponse(await read(7653n, true)));
      expect(other.explore?.sidoRank).toEqual({ areaCount: 2, position: 2 });
      expect(other.explore?.mostSubmitted).toEqual({
        value: explored.area!.value,
        auctionCount: 3,
        participants: explored.explore!.participants,
      });
      expect((await read(7652n, true)).explore?.sidoRank).toBeNull();
    });
  }, 240_000);
});
