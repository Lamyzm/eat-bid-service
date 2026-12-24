// docker PostgreSQL이 필요한 통합 시험이다. 업체 회차를 build와 core 두 곳에서 읽어도(ADR 0140) core에서 읽은 줄이 다음 build가 만들 줄과 모든 열에서 같고,
// 업체 회차를 읽는 칸과 회차 요약을 읽는 칸이 같은 시각에 같은 수를 내는지는 여기서만 확인할 수 있다. build는 dataplane 빌더의 SQL 사본으로 채운다.
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { before, COLLECTIONS, EVENING_AT, seedThrough } from "../../../../../../fixtures/collected-day.fixture";
import {
  buildFirmRounds, buildRoundSummary, collect, COLLECTED_BUSINESS_NUMBER, MY_PARTY, OTHER_PARTY, PURCHASER, seedCollectedIdentities, type Collection,
} from "../../../../../../fixtures/collected-rounds.fixture";
import { disposableDatabase, type TestSql } from "../../../../../../fixtures/disposable-database.fixture";
import { createUnitOfWork } from "../../../../../platform/database/unit-of-work";
import { DrizzleAccountRepository, type AccountDatabase } from "../../../../account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../../../../account/infrastructure/drizzle/drizzle-registered-business-reader";
import { GetFirmDetail } from "../../../application/firm-detail";
import { GetAuctionLedger } from "../../../application/get-auction-ledger";
import { GetMyResultPeriods } from "../../../application/get-my-result-periods";
import type { LearnedPickReader } from "../../../application/learned-pick-reader";
import { MyResultTallyReader } from "../../../application/my-result-tallies";
import { GetOrganizationDetail } from "../../../application/organization-detail";
import { DrizzleAuctionLedgerReader } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleFirmDetailReader } from "../../../infrastructure/drizzle/drizzle-firm-detail-reader";
import { DrizzleMyAuctionLedgerReader } from "../../../infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { DrizzleOrganizationDetailReader } from "../../../infrastructure/drizzle/drizzle-organization-detail-reader";
import { DrizzleReplayValueReader } from "../../../infrastructure/drizzle/drizzle-replay-value-reader";
import { DrizzleResultPeriodReader } from "../../../infrastructure/drizzle/drizzle-result-period-reader";
import { DrizzleValueCheckScoreReader } from "../../../infrastructure/drizzle/drizzle-value-check-score-reader";
import { ListOrganizationRounds } from "../../../organization-detail/application/list-organization-rounds";
import { DrizzleOrganizationRoundReader } from "../../../organization-detail/infrastructure/drizzle/drizzle-organization-round-reader";
import { firmRoundRelation } from "../infrastructure/drizzle/firm-round-relation";
import { readFirmRounds } from "../infrastructure/drizzle/firm-round-source-reader";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "1359-firm-round",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

type Row = Readonly<Record<string, unknown>> & { readonly auction_attempt_id: string; readonly result: string };

/** 배포 권한 파일이 준 권한만으로 업체 둘과 구매기관의 줄을 읽는다. 구매기관의 줄은 두 업체의 줄을 합친 것과 같아야 한다. */
async function firmRows(api: TestSql): Promise<Readonly<Record<"mine" | "other", ReadonlyMap<string, Row>>>> {
  const database = drizzle({ client: api });
  const rounds = await readFirmRounds(database);
  if (rounds === null) throw new Error("업체 회차의 활성 build가 없다");
  const relation = firmRoundRelation(rounds.source);
  const read = async (from: ReturnType<typeof relation.ofFirm>) =>
    [...await database.execute<Row>(sql`select entry.* from ${from} entry order by entry.supplier_party_id, entry.auction_attempt_id`)];
  const [mine, other, school] = [await read(relation.ofFirm(sql`${MY_PARTY}::bigint`)), await read(relation.ofFirm(sql`${OTHER_PARTY}::bigint`)), await read(relation.ofOrganization(sql`${PURCHASER}::bigint`))];
  expect([...mine, ...other]).toEqual(school);
  const byAttempt = (rows: readonly Row[]) => {
    const map = new Map(rows.map((row) => [row.auction_attempt_id, row]));
    expect(map.size).toBe(rows.length);
    return map;
  };
  return { mine: byAttempt(mine), other: byAttempt(other) };
}

const attempts = (rows: ReadonlyMap<string, Row>) => [...rows.keys()].join(" ");
const without = (rows: ReadonlyMap<string, Row>, attempt: string) => [...rows.values()].filter((row) => row.auction_attempt_id !== attempt);

/** 낮에 나온 결과(101, 104)까지 든 업체 회차 build다. 14:30(KST)에 core를 읽었다. */
const buildAfternoon = (owner: TestSql) => buildFirmRounds(owner, { readAt: "2026-12-14T05:30:00Z", activatedAt: "2026-12-14T05:44:00Z" });

describe("업체 회차와 그 뒤 수집을 합친 읽기(PostgreSQL)", () => {
  test("build 뒤에 수집한 공고를 core에서 한 번만 읽고, 그 줄은 다음 build가 만들 줄과 모든 열에서 같다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedCollectedIdentities(owner);
      await collect(owner, COLLECTIONS.noon);
      await collect(owner, COLLECTIONS.afternoon);
      await buildAfternoon(owner);
      expect(attempts((await firmRows(api)).mine)).toBe("101 104");

      await collect(owner, COLLECTIONS.margin);
      await collect(owner, COLLECTIONS.evening);
      await collect(owner, COLLECTIONS.replay);
      const evening = await firmRows(api);
      const source = await readFirmRounds(drizzle({ client: api }));
      expect([source?.source.publicationsAfterBuild, source?.source.resultsThrough?.toString()]).toEqual([2, EVENING_AT]);
      // 유찰(103, 108)과 취소(111)는 명단이 없고, 45일 넘게 뒤에 개찰한 110은 build도 싣지 않는다. 재처리가 실은 107은 다음 build가 낸다.
      expect(attempts(evening.mine)).toBe("101 102 104 106 113 114 115 116");
      expect(["102", "106", "116"].map((attempt) => evening.mine.get(attempt)?.result)).toEqual(["awarded", "above-floor", "not-awarded"]);
      // 예정가격이 단가인 회차는 기초금액 대비로 옮기지 않는다.
      expect([evening.mine.get("102")?.awarded_bid_rate, evening.mine.get("115")?.bid_base_rate]).toEqual(["89.6724", null]);

      await collect(owner, COLLECTIONS.dawn);
      // 낮 build에 명단이 있던 공고가 취소로 바뀌면 그 줄도 사라진다.
      const cancelled: Collection = {
        mode: "daily-reconcile", endedAt: "2026-12-14T21:40:00Z", progressedAt: "2026-12-14T21:41:00Z", rounds: [{ ...before(101), revision: 3101, status: "공고취소" }],
      };
      await collect(owner, cancelled);
      const dawn = await firmRows(api);
      expect([dawn.mine.has("101"), dawn.mine.get("104")?.result, dawn.other.get("104")?.result]).toEqual([false, "above-floor", "awarded"]);

      await buildFirmRounds(owner, { readAt: "2026-12-15T12:36:00Z", activatedAt: "2026-12-15T12:50:00Z" });
      const settled = await readFirmRounds(drizzle({ client: api }));
      expect([settled?.source.collected, settled?.source.publicationsAfterBuild]).toEqual([null, 0]);
      const rebuilt = await firmRows(api);
      expect(without(rebuilt.mine, "107")).toEqual([...dawn.mine.values()]);
      expect(without(rebuilt.other, "107")).toEqual([...dawn.other.values()]);
      expect(rebuilt.mine.get("107")?.result).toBe("awarded");
    });
  }, 240_000);

  test("학교 상세, 결과 화면, 업체 상세가 낮에 수집한 직후에도 다음 build 뒤에도 같은 낙찰 수를 낸다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedThrough(owner);
      // 저녁 앞 결과(114)까지 심은 뒤에 채워 build에도 114가 있다. 읽은 시각은 그 발행보다 앞이라 두 번 세면 여기서 드러난다.
      await buildAfternoon(owner);
      const screens = await registeredScreens(api);
      // 116은 뺀다. 낙찰 결정이 없는 명단은 장부가 하한 위 최저를 낙찰로 보고 업체 회차는 낙찰로 세지 않는데, 운영에는 지난 12달에 그런 공고가 없다(ADR 0140).
      await collect(owner, { ...COLLECTIONS.evening, rounds: COLLECTIONS.evening.rounds.filter((round) => round.attempt !== 116) });
      const same = (entered: number, mine: number, other: number) => ({
        school: { ledger: { entered, won: mine }, bidders: { entered, won: mine } },
        winners: { ledger: [mine, other], bidders: [mine, other], rounds: [mine, other] },
        month: { results: mine, firm: mine },
      });
      // 내 업체의 낙찰은 101, 102, 104이고 다른 업체의 낙찰은 106, 113, 114, 115다.
      expect(await screens("2026-12-14T13:30:00Z")).toEqual(same(7, 3, 4));

      await collect(owner, COLLECTIONS.replay);
      await collect(owner, COLLECTIONS.dawn);
      // 새벽 대조가 104의 낙찰 업체를 고쳤다.
      expect(await screens("2026-12-14T22:00:00Z")).toEqual(same(7, 2, 5));

      await buildRoundSummary(owner, { readAt: "2026-12-14T22:40:00Z", activatedAt: "2026-12-14T22:54:00Z" });
      await buildFirmRounds(owner, { readAt: "2026-12-15T12:36:00Z", activatedAt: "2026-12-15T12:50:00Z" });
      // 두 build가 모두 읽은 뒤에는 재처리가 실은 107도 양쪽에 있다.
      expect(await screens("2026-12-15T13:00:00Z")).toEqual(same(8, 3, 5));
    });
  }, 240_000);

  test("시험이 띄운 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});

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
  const ledgerRows = new DrizzleMyAuctionLedgerReader(database);
  const replay = new DrizzleReplayValueReader(database, new DrizzleValueCheckScoreReader(database));
  const tallies = new MyResultTallyReader(businesses, ledgerFacts, ledgerRows, new DrizzleResultPeriodReader(), replay);
  // 값은 이 시험이 보는 수가 아니다. 이용권이 없는 계정이라 읽을 값도 없다.
  const learned: LearnedPickReader = { read: async () => ({ byAuction: new Map(), valueBuild: null }) };
  const organizationId = BigInt(PURCHASER);

  return async (now: string) => {
    const clock = fixedClock(Temporal.Instant.from(now));
    const ledger = await Effect.runPromise(new GetAuctionLedger(snapshot, businesses, ledgerFacts, learned, clock)
      .execute({ workspaceId, scope: { kind: "organization", organizationId, months: 12, withWinner: true } }));
    const { bidders } = await Effect.runPromise(new GetOrganizationDetail(new DrizzleOrganizationDetailReader(database), clock).bidders(organizationId));
    const { rounds } = await Effect.runPromise(new ListOrganizationRounds(new DrizzleOrganizationRoundReader(database), clock)
      .execute({ organizationId, months: 12, itemFilter: { kind: "all" }, floorRate: null, before: null, pointsLimit: 0 }));
    const periods = await Effect.runPromise(new GetMyResultPeriods(snapshot, tallies, ledgerRows, clock).execute({ workspaceId, businessIds: null, daysOfMonth: null }));
    const firm = await Effect.runPromise(new GetFirmDetail(new DrizzleFirmDetailReader(database), { holdsPass: async () => true }, clock).profile({
      workspaceId, supplierPartyId: MY_PARTY_ID, scope: { period: "12m", awardMethodId: null, floorRate: null }, mostEnteredByDefault: false,
    }));
    if (firm.kind !== "ready") throw new Error("업체 상세를 읽지 못했다");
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
    };
  };
}
