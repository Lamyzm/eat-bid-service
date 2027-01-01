// docker PostgreSQL이 필요한 통합 시험이다. 학교 상세, 공고 상세의 지난 회차, 결과 화면, 업체 상세는 서로 다른 mart와 조회로 같은 이름의 수를 센다. 낮에 결과를 수집한
// 직후에도 다음 build 뒤에도 그 수가 같은지는 화면마다 자기 조회를 불러 봐야 안다(ADR 0140, 0141).
import { describe, expect, test } from "bun:test";
import { firmProfileV1ResponseSchema } from "@eatbid/contracts/api/v1/firms";
import {
  organizationBiddersV1ResponseSchema,
  organizationRoundHistoryV1ResponseSchema,
  organizationRoundsV1ResponseSchema,
} from "@eatbid/contracts/api/v1/organizations";
import { fixedClock, Temporal, type BaseRelativeBidRate } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { COLLECTIONS, EVENING_AT, seedUntilSecondBuild } from "../../fixtures/collected-day.fixture";
import { buildFirmRounds, buildRoundSummary, collect, COLLECTED_BUSINESS_NUMBER, MY_PARTY, OTHER_PARTY, PURCHASER } from "../../fixtures/collected-rounds.fixture";
import { disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { GetFirmDetail } from "../modules/procurement/application/firm-detail";
import { GetAuctionLedger } from "../modules/procurement/application/get-auction-ledger";
import { GetMyResultPeriods } from "../modules/procurement/application/get-my-result-periods";
import type { LearnedPickReader } from "../modules/procurement/application/learned-pick-reader";
import { MyResultTallyReader } from "../modules/procurement/application/my-result-tallies";
import { GetOrganizationDetail } from "../modules/procurement/application/organization-detail";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleFirmDetailReader } from "../modules/procurement/infrastructure/drizzle/drizzle-firm-detail-reader";
import { DrizzleMyAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { DrizzleOrganizationDetailReader } from "../modules/procurement/infrastructure/drizzle/drizzle-organization-detail-reader";
import { DrizzleReplayValueReader } from "../modules/procurement/infrastructure/drizzle/drizzle-replay-value-reader";
import { DrizzleResultPeriodReader } from "../modules/procurement/infrastructure/drizzle/drizzle-result-period-reader";
import { DrizzleValueCheckScoreReader } from "../modules/procurement/infrastructure/drizzle/drizzle-value-check-score-reader";
import { ListMyOrganizationBids } from "../modules/procurement/organization-detail/application/list-my-organization-bids";
import { ListOrganizationRoundHistory } from "../modules/procurement/organization-detail/application/list-organization-round-history";
import { ListOrganizationRounds } from "../modules/procurement/organization-detail/application/list-organization-rounds";
import { DrizzleOrganizationOwnBidReader } from "../modules/procurement/organization-detail/infrastructure/drizzle/drizzle-organization-own-bid-reader";
import { DrizzleOrganizationRoundHistoryReader } from "../modules/procurement/organization-detail/infrastructure/drizzle/drizzle-organization-round-history-reader";
import { DrizzleOrganizationRoundReader } from "../modules/procurement/organization-detail/infrastructure/drizzle/drizzle-organization-round-reader";
import { toOrganizationRoundHistoryResponse } from "../modules/procurement/organization-detail/presentation/http/organization-round-history.presenter";
import { toOrganizationRoundsResponse } from "../modules/procurement/organization-detail/presentation/http/organization-rounds.presenter";
import { toFirmProfileResponse } from "../modules/procurement/presentation/http/firm-detail.presenter";
import { toOrganizationBiddersResponse } from "../modules/procurement/presentation/http/organization-detail.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { AccountReplayValues } from "../modules/procurement/shared/value-split/application/account-replay-values";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "1359-same-counts",
  migrationApplyCount: 1,
  seed: async () => undefined,
});
const DAWN_AT = "2026-12-14T21:31:00Z";

describe("화면마다 다른 조회로 세는 같은 이름의 수(PostgreSQL)", () => {
  test("학교 상세, 결과 화면, 업체 상세가 낮에 수집한 직후에도 다음 build 뒤에도 같은 낙찰 수를 낸다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedUntilSecondBuild(owner);
      // 저녁 앞 결과(114)까지 심은 뒤에 채워 build에도 114가 있다. 읽은 시각은 그 발행보다 앞이라 두 번 세면 여기서 드러난다.
      await buildFirmRounds(owner, { readAt: "2026-12-14T05:30:00Z", activatedAt: "2026-12-14T05:44:00Z" });
      const screens = await registeredScreens(api);
      // 116은 뺀다. 낙찰 결정이 없는 명단은 장부가 하한 위 최저를 낙찰로 보고 업체 회차는 낙찰로 세지 않는데, 운영에는 지난 12달에 그런 공고가 없다(ADR 0141).
      await collect(owner, { ...COLLECTIONS.evening, rounds: COLLECTIONS.evening.rounds.filter((round) => round.attempt !== 116) });
      const same = (entered: number, mine: number, other: number, resultsThrough: string, publicationsAfterBuild: number) => ({
        school: { ledger: { entered, won: mine }, bidders: { entered, won: mine } },
        winners: { ledger: [mine, other], bidders: [mine, other], rounds: [mine, other] },
        month: { results: mine, firm: mine },
        // 만든 시각이 다른 두 mart를 읽어도 담은 결과의 범위는 같다.
        basis: Array.from({ length: 3 }, () => ({ resultsThrough, publicationsAfterBuild })),
        itemUnread: entered,
        history: { roundsDiffering: [], entered, basis: { resultsThrough, publicationsAfterBuild } },
      });
      // 내 업체의 낙찰은 101, 102, 104이고 다른 업체의 낙찰은 106, 113, 114, 115다.
      expect(await screens("2026-12-14T13:30:00Z")).toEqual(same(7, 3, 4, EVENING_AT, 2));

      await collect(owner, COLLECTIONS.replay);
      await collect(owner, COLLECTIONS.dawn);
      // 새벽 대조가 104의 낙찰 업체를 고쳤다.
      expect(await screens("2026-12-14T22:00:00Z")).toEqual(same(7, 2, 5, DAWN_AT, 3));

      await buildRoundSummary(owner, { readAt: "2026-12-14T22:40:00Z", activatedAt: "2026-12-14T22:54:00Z" });
      await buildFirmRounds(owner, { readAt: "2026-12-15T12:36:00Z", activatedAt: "2026-12-15T12:50:00Z" });
      // 두 build가 모두 읽은 뒤에는 재처리가 실은 107도 양쪽에 있다.
      expect(await screens("2026-12-15T13:00:00Z")).toEqual(same(8, 3, 5, DAWN_AT, 0));
    });
  }, 240_000);

  test("시험이 띄운 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});

interface RoundValues {
  readonly id: bigint;
  readonly winning: BaseRelativeBidRate | null;
  readonly floor: BaseRelativeBidRate | null;
}

/** 한쪽에만 있거나 값이 다른 공고의 번호다. */
function roundsDiffering(left: readonly RoundValues[], right: readonly RoundValues[]): readonly string[] {
  const values = ({ id, winning, floor }: RoundValues) => `${id} ${winning} ${floor}`;
  const all = [...left.map(values), ...right.map(values)];
  return all.filter((value) => all.indexOf(value) === all.lastIndexOf(value)).sort();
}

const MY_PARTY_ID = BigInt(MY_PARTY);
const OTHER_PARTY_ID = BigInt(OTHER_PARTY);

/** 내 사업장을 등록하고, 같은 이름으로 나가는 수를 칸마다 자기 조회로 읽는 함수를 돌려준다. */
async function registeredScreens(api: TestSql) {
  const database = drizzle({ client: api });
  const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
  const { workspace, principalId } = await account.initializeAccount({ subject: "firms-1359", workspaceName: "업체 회차 시험" });
  const workspaceId = workspace.workspaceId;
  const registered = await account.registerBusiness({ workspaceId, principalId, businessNumber: COLLECTED_BUSINESS_NUMBER });
  if (registered.kind !== "registered") throw new Error("시험 사업장 등록이 실패했다");
  const snapshot = createUnitOfWork({
    transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
  });
  const businesses = new DrizzleRegisteredBusinessReader();
  const ledgerFacts = new DrizzleAuctionLedgerReader();
  const ledgerRows = new DrizzleMyAuctionLedgerReader();
  const replay = new DrizzleReplayValueReader(database, new DrizzleValueCheckScoreReader(database));
  const tallies = new MyResultTallyReader(businesses, ledgerFacts, ledgerRows, new DrizzleResultPeriodReader(), new AccountReplayValues(replay));
  // 값은 이 시험이 보는 수가 아니다. 이용권이 없는 계정이라 읽을 값도 없다.
  const learned: LearnedPickReader = { read: async () => ({ byAuction: new Map(), valueBuild: null }) };
  const organizationId = BigInt(PURCHASER);

  return async (now: string) => {
    const clock = fixedClock(Temporal.Instant.from(now));
    const ledger = await Effect.runPromise(new GetAuctionLedger(snapshot, businesses, ledgerFacts, learned, clock)
      .execute({ workspaceId, scope: { kind: "organization", organizationId, months: 12, withWinner: true } }));
    const school = new GetOrganizationDetail(new DrizzleOrganizationDetailReader(database), clock);
    const schoolBidders = await Effect.runPromise(school.bidders(organizationId));
    const { bidders } = schoolBidders;
    const itemUnread = await Effect.runPromise(school.bidders(organizationId, { months: 12, itemFilter: { kind: "unknown" }, floorSplit: false }));
    const schoolRounds = await Effect.runPromise(new ListOrganizationRounds(new DrizzleOrganizationRoundReader(database), clock)
      .execute({ organizationId, months: 12, itemFilter: { kind: "all" }, floorRate: null, before: null, around: null, pointsLimit: 0 }));
    const history = await Effect.runPromise(new ListOrganizationRoundHistory(new DrizzleOrganizationRoundHistoryReader(database), clock)
      .execute({ organizationId, itemFilter: { kind: "all" } }));
    const ownBids = await Effect.runPromise(new ListMyOrganizationBids(snapshot, businesses, new DrizzleOrganizationOwnBidReader(), clock)
      .execute({ workspaceId, organizationId }));
    const periods = await Effect.runPromise(new GetMyResultPeriods(snapshot, tallies, ledgerRows, clock).execute({ workspaceId, businessIds: null, daysOfMonth: null }));
    const firm = await Effect.runPromise(new GetFirmDetail(new DrizzleFirmDetailReader(database), { holdsPass: async () => true }, clock).profile({
      workspaceId, supplierPartyId: MY_PARTY_ID, scope: { period: "12m", awardMethodId: null, floorRate: null }, mostEnteredByDefault: false,
    }));
    if (firm.kind !== "ready") throw new Error("업체 상세를 읽지 못했다");
    const { rounds } = schoolRounds;
    const profile = firmProfileV1ResponseSchema.parse(toFirmProfileResponse(firm, { collected: true }));
    if (profile.state !== "ready") throw new Error("업체 상세의 응답이 준비되지 않았다");
    const bidder = (party: bigint) => bidders.find((row) => row.supplierPartyId === party);
    const wonIn = (rows: readonly { readonly winner?: { readonly supplierPartyId: bigint } | null }[]) =>
      [MY_PARTY_ID, OTHER_PARTY_ID].map((party) => rows.filter((row) => row.winner?.supplierPartyId === party).length);
    return {
      // 학교 상세의 `이 학교에서 내 성적`과 `자주 넣는 업체`의 내 사업장이다.
      school: {
        ledger: { entered: ledger.rows.filter((row) => row.own !== null).length, won: ledger.rows.filter((row) => row.own?.won === true).length },
        bidders: { entered: bidder(MY_PARTY_ID)?.bidCount, won: bidder(MY_PARTY_ID)?.wonCount },
      },
      // `낙찰 업체`, `자주 넣는 업체`, 공고 상세의 지난 회차 목록이다. 내 업체와 다른 업체의 낙찰 수다.
      winners: { ledger: wonIn(ledger.rows), bidders: [bidder(MY_PARTY_ID)?.wonCount, bidder(OTHER_PARTY_ID)?.wonCount], rounds: wonIn(rounds) },
      // 홈과 결과 화면의 이번 달 낙찰과 업체 상세의 이번 달 막대다. 홈과 결과 화면이 같은 수인지는 회차 요약 시험이 본다.
      month: {
        results: periods.months.find((row) => row.month === "2026-12")?.figures.won,
        firm: firm.value.facts.months.find((row) => row.month === "2026-12")?.wonCount,
      },
      // `include=collected`로 물은 세 응답이 밝히는 결과 수집의 범위다.
      basis: [
        profile.meta.collected,
        organizationBiddersV1ResponseSchema.parse(toOrganizationBiddersResponse(schoolBidders, { collected: true })).meta.collected,
        organizationRoundsV1ResponseSchema.parse(toOrganizationRoundsResponse(schoolRounds, { collected: true })).meta.collected,
      ],
      // 품목을 적지 않은 공고뿐인 자료라, build가 읽기 전의 공고까지 모두 `품목 미확인`이다.
      itemUnread: itemUnread.auctionCount,
      // 공고 상세의 펼친 차트다. 지난 회차 목록과 낙찰값이나 하한이 다른 공고가 있으면 그 번호를 적는다.
      history: {
        roundsDiffering: roundsDiffering(
          history.rounds.map((row) => ({ id: row.auctionAttemptId, winning: row.winning, floor: row.floor })),
          rounds.map((row) => ({
            id: row.auctionAttemptId, winning: row.outcome.state === "awarded" ? row.outcome.winning?.rate ?? null : null, floor: row.floor?.rate ?? null,
          })),
        ),
        entered: ownBids.businesses[0]?.sampleCount,
        basis: organizationRoundHistoryV1ResponseSchema.parse(toOrganizationRoundHistoryResponse(history)).meta.collected,
      },
    };
  };
}
