// docker PostgreSQL이 필요한 통합 테스트다. 번호표 자료(`ticket-database.fixture.ts`) 위에 로그인까지 켠 실제 서버를 띄우고, 운영 절차 문서의 SQL을 그대로
// 실행해 점검 계정을 만든다(ADR 0151). 여기서만 확인되는 것은 셋이다. 점검 계정이 고객의 번호를 똑같이 등록해도 고객 쪽 조회가 한 글자도 달라지지 않는지,
// 점검 세션으로 모든 읽기를 불러도 `app`에 아무것도 저장되지 않는지, 값이 실린 고객 응답에 다른 고객이 드러나지 않는지다. 새 조회나 새 읽기 operation이 생기면 이 시험이 함께 본다.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  internalOperations,
  meV1Operations,
  myBidBoardV1Operations,
  publicHttpOperationRegistry,
  sessionV1Operations,
  type PublicHttpOperation,
} from "@eatbid/contracts";
import { fixedClock } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import type { SQL } from "drizzle-orm";
import request from "supertest";

import { createBareAccount, createTestAuth, signInThroughAdapter, testAuthSecret } from "../../fixtures/auth-session.fixture";
import { repositoryRoot, type DisposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { withBusinessNumberCheckDigit } from "../../fixtures/read-plan/operation-check";
import { operationSamples, sampleRequestPath, type OperationSampleContext } from "../../fixtures/read-plan/operation-samples";
import { rewrite, TEN_SHOPS, ticketDatabase } from "../../fixtures/ticket-database.fixture";
import { TICKET_NOW } from "../../fixtures/ticket-values.fixture";
import { createApp } from "../bootstrap/create-app";
import { DrizzleAccountRepository } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { splitWorkspacesQuery } from "../modules/procurement/past-split-warmup/infrastructure/drizzle/drizzle-split-workspace-reader";
import { numberProfilesQuery, seatAccountsQuery } from "../modules/procurement/shared/value-split/infrastructure/drizzle/ticket-queries";
import { parseEnvironment } from "../platform/config/environment";

type Server = Awaited<ReturnType<Awaited<ReturnType<typeof createApp>>["listen"]>>;

const origin = "http://localhost:3000";
const TOKEN = "speed-probe-token-".padEnd(40, "x");
/** 자료의 합성 번호는 검증번호가 맞지 않아 응답 schema가 거절한다. 사업장마다 검증번호가 맞는 지어낸 번호로 바꾼다. */
const NUMBERS = TEN_SHOPS.map((_, index) => withBusinessNumberCheckDigit(`${910_000_001 + index}0`));
const OPEN_BID_NO = "E261204-000001-0";
/** 주소는 내 자료지만 운영자만 보는 읽기다. 고객도 403을 받는다. */
const OPERATOR_ONLY_MINE = ["getMyBidReview", "findMyFloorBids", "findMyFloorRegion"];

/** 투찰 이력이 없어 운영자가 지역을 정해 줘야 하는 번호다. */
const UNSEEN_NUMBER = withBusinessNumberCheckDigit("9200000010");

const procedure = readFileSync(resolve(repositoryRoot, "docs/operations/speed-probe.md"), "utf8");
/** 운영자가 psql로 실행할 문장이다. 문서와 시험이 갈라지지 않게 문서에서 읽는다. */
function procedureSql(name: "create-account" | "add-numbers", numbers: readonly string[]): string {
  const block = new RegExp(`<!-- speed-probe:${name} .*?-->\\r?\\n\`\`\`sql\\r?\\n([\\s\\S]*?)\`\`\``).exec(procedure);
  return block![1]!.replaceAll(":'numbers'", `'${numbers.join(",")}'`);
}

/**
 * 고객의 번호를 그대로, 고객보다 먼저 등록한 꼴로 만든다. 번호의 주인을 정하는 규칙이 점검 계정을 고를 수 있는 가장 나쁜 경우다. 투찰 이력이 없는
 * 번호도 하나 더해, 지역을 정할 사업장 목록에 들 수 있게 한다.
 */
async function createProbeAccount(owner: TestSql): Promise<void> {
  await owner.unsafe(procedureSql("create-account", NUMBERS));
  await owner.unsafe(procedureSql("add-numbers", [UNSEEN_NUMBER]));
  await owner`update app.registered_business set registered_at = '2026-01-01T00:00:00Z'
               where workspace_id = (select workspace_id from app.workspace where kind = 'probe')`;
}

interface Running {
  readonly server: Server;
  readonly owner: TestSql;
  readonly api: TestSql;
  /** 계정 1의 구성원이면서 운영자다. */
  readonly customer: string;
  readonly requestSession: () => Promise<request.Response>;
  readonly probeCookie: () => Promise<string>;
}

async function prepare({ owner, api }: DisposableDatabase): Promise<string> {
  for (const [index, number] of NUMBERS.entries()) {
    const seeded = String(9_100_000_001 + index);
    await rewrite(owner, `update core.code_value set code = '${number}' where code = '${seeded}'`);
    await rewrite(owner, `update app.registered_business set business_number = '${number}' where business_number = '${seeded}'`);
  }
  await rewrite(owner, `update core.auction_revision set display_bid_no = '${OPEN_BID_NO}' where auction_attempt_id = 1`);
  // 값 화면은 열린 공고의 참여 수가 있어야 값을 낸다. 활성 값 build와 같은 원천에 스냅숏 하나를 더한다.
  await rewrite(owner, `
    insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at, computed_at, activated_at, row_count)
    overriding system value
    select 904, 'open_auction_snapshot', source_release_id, 'open-1', builder_version, 'eat:auction-location-sigungu', 'active', as_of, started_at, computed_at, activated_at, 6
      from mart.build where mart_name = 'learned_pick_value' and status = 'active';
    insert into mart.open_auction_snapshot
      (build_id, auction_attempt_id, observed_at, observation_id, bid_count, closes_at, base_amount, currency, item_label, floor_rate, terms_revision_id, source_status_label)
    select 904, revision.auction_attempt_id, '2026-12-06T00:30:00Z', revision.observation_id, 12, revision.deadline_at, revision.base_amount, 'KRW', '육류', 90.000,
           revision.auction_revision_id, revision.source_status
      from core.auction_revision revision where revision.auction_attempt_id between 1 and 6`);
  // 값 대상 view는 DB 시계로 이용권을 본다. 시험을 돌리는 날과 관계없이 살아 있게 한다.
  await rewrite(owner, `update app.account_pass set ends_at = now() + interval '1 year'`);
  await owner`select setval(pg_get_serial_sequence('app.principal', 'principal_id'), 100)`;
  await owner`select setval(pg_get_serial_sequence('app.workspace', 'workspace_id'), 100)`;
  const session = await signInThroughAdapter(createTestAuth(api).auth, { email: "customer@example.com" });
  await owner`insert into app.identity_subject (principal_id, provider, issuer, subject) values (1, 'better-auth', 'urn:eatbid:auth', ${session.userId})`;
  await owner`insert into app.workspace_membership (workspace_id, principal_id, role) values (1, 1, 'owner')`;
  await owner`insert into app.principal_default_workspace (principal_id, workspace_id) values (1, 1)`;
  await owner`insert into app.operator_grant (principal_id, granted_by_principal_id, reason) values (1, 1, '점검 계정 시험')`;
  return session.headers.get("cookie")!;
}

async function withServer(work: (running: Running) => Promise<void>): Promise<void> {
  await ticketDatabase.withDatabase(async (database) => {
    const customer = await prepare(database);
    const runtime = await createApp({
      environment: parseEnvironment({
        NODE_ENV: "test", PORT: "0", CORS_ORIGINS: origin, DATABASE_URL: database.apiUrl,
        BETTER_AUTH_SECRET: testAuthSecret, BETTER_AUTH_URL: origin, GOOGLE_CLIENT_ID: "client-id", GOOGLE_CLIENT_SECRET: "client-secret",
        EATBID_SPEED_PROBE_TOKEN: TOKEN, EATBID_FIRM_PAGES: "on",
      }),
      clock: fixedClock(TICKET_NOW),
      logWriter: () => undefined,
    });
    try {
      const server = await runtime.listen(0, "127.0.0.1");
      const requestSession = async () => await request(server).post(internalOperations.issueSpeedProbeSession.path).set("authorization", `Bearer ${TOKEN}`);
      await work({
        server, owner: database.owner, api: database.api, customer, requestSession,
        probeCookie: async () => {
          const response = await requestSession();
          expect(response.status).toBe(204);
          return [response.get("set-cookie") ?? []].flat().map((cookie) => cookie.split(";")[0]!).join("; ");
        },
      });
    } finally {
      await runtime.shutdown();
    }
  });
  await ticketDatabase.expectOwnedContainersCleanedUp();
}

const read = async (server: Server, cookie: string, path: string) => await request(server).get(path).set("cookie", cookie);

const operationOf = (operationId: string): PublicHttpOperation => publicHttpOperationRegistry.find((entry) => entry.operationId === operationId)!;

const sampleContext = (businessId: bigint): OperationSampleContext => ({
  samples: {
    supplierPartyId: 501n, organizationId: 1n, auctionAttemptId: 10_001n, auctionRevisionId: 20_001n, sidoCodeValueId: 411n, sigunguCodeValueId: 411n,
    eligibilityAreaCodeValueId: 411n, awardMethodCodeValueId: 1n, floorRate: "90.000", anchor: TICKET_NOW, roundSummaryBuildId: null,
    workspaceId: 1n, recentOrganizationAttemptIds: [], supplierAttemptIds: [],
  },
  workspaceId: 1n, counterpartWorkspaceId: 2n, businessIds: [businessId], supplierPartyIds: [501n], openAttemptId: 1n, openBidNo: OPEN_BID_NO,
  openAttemptIds: [1n, 2n, 3n, 4n, 5n, 6n],
  observationAttempts: Array.from({ length: 5 }, (_, index) => ({ attemptId: String(index + 2), revisionId: String(index + 1_002) })),
  snapshotBuildId: 1n, roundSummaryBuildId: 1n, today: "2026-12-06", yearAgo: "2025-12-07", month: "2026-12", monthYearAgo: "2026-01",
  valueCheckTargetId: 1n, collectionSourceId: 1n,
});

const pathOf = (operation: PublicHttpOperation, context: OperationSampleContext): string =>
  sampleRequestPath(operation, operationSamples[operation.operationId]!(context));

/** `app` 표마다 내용 전체의 요약이다. 줄 수만 세면 있는 줄을 고쳐 쓰는 저장을 놓친다. 로그인 표는 세션을 내주면 당연히 달라지므로 뺀다. */
async function appContents(owner: TestSql): Promise<Record<string, string>> {
  const tables = await owner<{ name: string }[]>`
    select table_name as name from information_schema.tables
     where table_schema = 'app' and table_type = 'BASE TABLE' and table_name not like 'auth\\_%' order by table_name`;
  const contents: Record<string, string> = {};
  for (const { name } of tables) {
    const [row] = await owner.unsafe<{ digest: string }[]>(`select count(*) || ':' || coalesce(md5(string_agg(line::text, '|' order by line::text)), '') as digest from app."${name}" line`);
    contents[name] = row!.digest;
  }
  return contents;
}

const changedTables = (before: Record<string, string>, after: Record<string, string>): string[] =>
  Object.keys(after).filter((name) => before[name] !== after[name]);

/** 고객을 세거나 고르거나 견주는 조회의 답 전부다. */
async function customerSide({ server, api, owner, customer }: Running): Promise<Record<string, unknown>> {
  const operator = async (operationId: string) => {
    const response = await read(server, customer, pathOf(operationOf(operationId), sampleContext(21n)));
    expect([operationId, response.status]).toEqual([operationId, 200]);
    return response.body as unknown;
  };
  const rows = async (query: SQL) => [...await drizzle({ client: api }).execute(query)];
  return {
    customers: await operator("listOperatorCustomers"),
    customer: await operator("getOperatorCustomer"),
    tasks: await operator("listOperatorTasks"),
    unsetAreas: await operator("listOperatorUnsetBusinesses"),
    seatCandidates: await operator("listOperatorWorkspaces"),
    warmedWorkspaces: await rows(splitWorkspacesQuery()),
    numberOwners: await rows(numberProfilesQuery([1n])),
    seatAccounts: await rows(seatAccountsQuery(TICKET_NOW)),
    valueTargets: [...await owner`select workspace_id::text, registered_business_id::text from app.learned_pick_value_target order by 1, 2`],
  };
}

describe("점검 계정과 고객", () => {
  test("점검 계정이 고객의 번호를 먼저 등록해도 고객 쪽 조회는 달라지지 않는다", async () => {
    await withServer(async (running) => {
      const before = await customerSide(running);
      expect(before.valueTargets).toHaveLength(NUMBERS.length);

      await createProbeAccount(running.owner);
      expect(await customerSide(running)).toEqual(before);

      // 점검 계정에는 자리도 이용권도 주지 않는다. 잘못 주었더라도 고객의 공고에 끼지 않는다. 값을 계산할 사업장 목록만 이용권을 그대로 따른다.
      await running.owner`
        insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
        select workspace_id, 411, 1402, '2026-09-01T00:00:00Z', 1 from app.workspace where kind = 'probe'`;
      await running.owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
        select workspace_id, '2026-09-01T00:00:00Z', now() + interval '1 year', 'pilot', 1, '2026-09-01T00:00:00Z' from app.workspace where kind = 'probe'`;
      const misplaced = await customerSide(running);
      expect(Object.keys(before).filter((key) => !Bun.deepEquals(before[key], misplaced[key]))).toEqual(["valueTargets"]);

      // 같은 계정이 고객이었다면 달라졌을 조회다.
      await rewrite(running.owner, "update app.workspace set kind = 'customer' where kind = 'probe'");
      const asCustomer = await customerSide(running);
      expect(Object.keys(before).filter((key) => !Bun.deepEquals(before[key], asCustomer[key])))
        .toEqual(["customers", "customer", "tasks", "unsetAreas", "seatCandidates", "warmedWorkspaces", "numberOwners", "seatAccounts", "valueTargets"]);
    });
  }, 180_000);

  test("점검 계정과 같은 번호로 가입한 고객의 새 고객 사건에 점검 계정이 남지 않는다", async () => {
    await withServer(async ({ owner, api }) => {
      await createProbeAccount(owner);
      await rewrite(owner, "delete from app.registered_business where workspace_id <> (select workspace_id from app.workspace where kind = 'probe')");
      const register = async (subject: string) => {
        const { principalId, workspace } = await createBareAccount(api, subject);
        await new DrizzleAccountRepository(drizzle({ client: api })).registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: NUMBERS[0]! });
        const [event] = await owner<{ same: string }[]>`
          select same_number_workspace_ids::text as same from app.operator_event where workspace_id = ${workspace.workspaceId.toString()} and kind = 'customer_registered'`;
        return { workspaceId: workspace.workspaceId, same: event!.same };
      };

      const first = await register("first-customer");
      expect(first.same).toBe("{}");
      // 같은 번호의 고객은 그대로 남는다.
      expect((await register("second-customer")).same).toBe(`{${first.workspaceId}}`);
    });
  }, 180_000);

  test("점검 세션은 화면이 쓰는 읽기를 모두 열되 app에 아무것도 저장하지 않는다", async () => {
    await withServer(async (running) => {
      const { server, owner, customer } = running;
      await createProbeAccount(owner);
      const probe = await running.probeCookie();
      expect((await read(server, probe, sessionV1Operations.getCurrentSession.buildPath({ path: undefined }))).body).toMatchObject({ state: "active" });
      const [business] = await owner<{ id: string }[]>`
        select min(registered_business_id)::text as id from app.registered_business
         where workspace_id = (select workspace_id from app.workspace where kind = 'probe')`;
      // 세션을 내준 뒤에 권한 줄이 잘못 붙은 경우다. 이래도 운영자만 보는 읽기는 열리지 않아야 한다.
      await owner`insert into app.operator_grant (principal_id, granted_by_principal_id, reason)
                    select principal_id, 1, '점검 계정 시험' from app.workspace_membership
                     where workspace_id = (select workspace_id from app.workspace where kind = 'probe')`;
      const reads = publicHttpOperationRegistry.filter((operation) => operation.method === "get" && operation.implementationOwner === "server");
      const readAll = async (cookie: string, businessId: bigint) => {
        const statuses: Record<string, number> = {};
        for (const operation of reads) statuses[operation.operationId] = (await read(server, cookie, pathOf(operation, sampleContext(businessId)))).status;
        return statuses;
      };

      const before = await appContents(owner);
      const probeStatuses = await readAll(probe, BigInt(business!.id));
      expect(changedTables(before, await appContents(owner))).toEqual([]);

      const customerStatuses = await readAll(customer, 21n);
      expect(changedTables(before, await appContents(owner))).toEqual(["bid_display_record", "firm_search_usage", "value_split_assignment"]);
      // 응답이 다른 것은 운영자만 보는 읽기뿐이다. 나머지는 고객이 여는 화면과 같은 답을 받아야 화면의 속도를 잴 수 있다.
      const different = reads.filter(({ operationId }) => probeStatuses[operationId] !== customerStatuses[operationId]);
      expect(different.map(({ operationId }) => probeStatuses[operationId])).toEqual(different.map(() => 403));
      expect(different.filter(({ openApiPath }) => !openApiPath.includes("/operator/")).map(({ operationId }) => operationId)).toEqual(OPERATOR_ONLY_MINE);

      // 주소는 모두가 쓰지만 조건 하나가 운영자 권한을 묻는 두 읽기다.
      const operatorSession = sessionV1Operations.getCurrentSession.buildPath({ path: undefined, query: { include: "operator" } });
      const browsedFirm = myBidBoardV1Operations.getMyBidBoard.buildPath({ path: undefined, query: { firm: "501" } });
      expect((await read(server, probe, operatorSession)).body).toMatchObject({ state: "active", operator: false });
      expect((await read(server, customer, operatorSession)).body).toMatchObject({ state: "active", operator: true });
      expect((await read(server, probe, browsedFirm)).status).toBe(403);
      expect((await read(server, customer, browsedFirm)).status).toBe(200);

      // 이용권 안내가 아니라 값 화면이 열리고, 값 칸은 모두 계산 전이다. 고객의 같은 칸에는 값이 있다.
      const cellStates = async (cookie: string, businessId: bigint) => {
        const response = await read(server, cookie, pathOf(operationOf("getMyNoticeValues"), sampleContext(businessId)));
        const { rows } = response.body as { rows: { businesses: { cell: { state: string } }[] }[] };
        return [...new Set(rows.flatMap((row) => row.businesses.map(({ cell }) => cell.state)))];
      };
      expect(await cellStates(probe, BigInt(business!.id))).toEqual(["not-computed"]);
      expect(await cellStates(customer, 21n)).toContain("value");
    });
  }, 180_000);

  test("점검 계정이 정한 꼴이 아니면 세션을 내주지 않는다", async () => {
    await withServer(async ({ owner, requestSession }) => {
      const status = async () => (await requestSession()).status;
      expect(await status()).toBe(409);

      await createProbeAccount(owner);
      expect(await status()).toBe(204);

      const probeWorkspace = "(select workspace_id from app.workspace where kind = 'probe')";
      const probePrincipal = `(select principal_id from app.principal_default_workspace where workspace_id = ${probeWorkspace})`;
      const broken = [
        ["고객이 함께 들어 있다", `insert into app.workspace_membership (workspace_id, principal_id, role) values (${probeWorkspace}, 1, 'owner')`,
          `delete from app.workspace_membership where workspace_id = ${probeWorkspace} and principal_id = 1`],
        ["기본 계정이 고객 계정이다", `update app.principal_default_workspace set workspace_id = 1 where principal_id = ${probePrincipal}`,
          "update app.principal_default_workspace set workspace_id = (select workspace_id from app.workspace where kind = 'probe') where principal_id <> 1"],
        ["운영자 권한이 있다", `insert into app.operator_grant (principal_id, granted_by_principal_id, reason) values (${probePrincipal}, 1, '점검 계정 시험')`,
          `delete from app.operator_grant where principal_id = ${probePrincipal}`],
        ["이용권이 있다", `update app.account_pass set workspace_id = ${probeWorkspace} where workspace_id = 1`,
          `update app.account_pass set workspace_id = 1 where workspace_id = ${probeWorkspace}`],
        ["Google 계정이 이어져 있다", `insert into app.auth_account (id, "accountId", "providerId", "userId", "createdAt", "updatedAt")
            select 'probe-google', 'probe-google', 'google', id, now(), now() from app.auth_user where id = 'speed-probe'`,
          "delete from app.auth_account where id = 'probe-google'"],
      ] as const;
      for (const [reason, breakIt, restore] of broken) {
        await rewrite(owner, breakIt);
        expect([reason, await status()]).toEqual([reason, 409]);
        await rewrite(owner, restore);
        expect([reason, await status()]).toEqual([reason, 204]);
      }
    });
  }, 180_000);
});

describe("값이 실린 고객 응답", () => {
  test("같은 공고의 번호를 나눠 받은 다른 고객과 번호의 순서, 배정 규칙의 버전이 드러나지 않는다", async () => {
    await withServer(async ({ server, owner, customer }) => {
      // 첫 사업장(업체 501)을 다른 고객의 것으로 바꾼다. 투찰이 가장 많아 첫 번호를 받고, 나머지는 그 업체의 목록에서 값을 받는다.
      await rewrite(owner, "update app.registered_business set workspace_id = 3 where registered_business_id = 21");
      for (const operationId of ["getMyBidBoard", "getMyNoticeValues", "listMyNoticeValueStates", "getMyAuctionBidValues", "getMyBusinessBidValue", "getMyHome", "getMyPanelNotice"]) {
        const { status, text } = await read(server, customer, pathOf(operationOf(operationId), sampleContext(22n)));
        const told = [`"501"`, NUMBERS[0]!, "split-", "equence", "assigned", "asisSupplier"].filter((word) => text.includes(word));
        expect([operationId, status, told]).toEqual([operationId, 200, []]);
      }
      // 이 고객의 값이 다른 고객 업체의 목록에서 나온 공고가 실제로 있어야 위의 확인에 뜻이 있다.
      const [shared] = await owner<{ notices: number }[]>`
        select count(distinct mine.auction_attempt_id)::integer as notices
          from app.value_split_assignment mine
          join app.value_split_assignment other on other.auction_attempt_id = mine.auction_attempt_id and other.workspace_id = 3
         where mine.workspace_id = 1 and mine.basis_supplier_party_id = 501 and mine.assignment_sequence > 1`;
      expect(shared!.notices).toBeGreaterThan(0);
    });
  }, 180_000);
});
