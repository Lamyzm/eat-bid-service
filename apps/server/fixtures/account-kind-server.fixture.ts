/**
 * @module 책임: 고객이 아닌 계정(점검 계정, 체험 계정)이 고객 쪽에 섞이지 않는지 보는 통합 시험의 공통 준비를 소유한다(ADR 0151·0159). 번호표 자료
 * (`ticket-database.fixture.ts`) 위에 로그인까지 켠 실제 서버를 띄우고, 고객을 세거나 고르는 조회의 답 전부(`customerSide`)와 `app` 표의 내용
 * (`appContents`)을 읽는 함수를 낸다. 고객을 세는 조회가 새로 생기면 `customerSide`에 더한다.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { internalOperations, publicHttpOperationRegistry, type PublicHttpOperation } from "@eatbid/contracts";
import { fixedClock } from "@eatbid/domain";
import { expect } from "bun:test";
import type { SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import request from "supertest";

import { createApp } from "../src/bootstrap/create-app";
import { splitWorkspacesQuery } from "../src/modules/procurement/past-split-warmup/infrastructure/drizzle/drizzle-split-workspace-reader";
import { numberProfilesQuery, seatAccountsQuery } from "../src/modules/procurement/shared/value-split/infrastructure/drizzle/ticket-queries";
import { parseEnvironment } from "../src/platform/config/environment";
import { createTestAuth, signInThroughAdapter, testAuthSecret } from "./auth-session.fixture";
import { repositoryRoot, type DisposableDatabase, type TestSql } from "./disposable-database.fixture";
import { withBusinessNumberCheckDigit } from "./read-plan/operation-check";
import { operationSamples, sampleRequestPath, type OperationSampleContext } from "./read-plan/operation-samples";
import { rewrite, TEN_SHOPS, ticketDatabase } from "./ticket-database.fixture";
import { TICKET_NOW } from "./ticket-values.fixture";

type Server = Awaited<ReturnType<Awaited<ReturnType<typeof createApp>>["listen"]>>;

export const TEST_SERVER_ORIGIN = "http://localhost:3000";
const TOKEN = "speed-probe-token-".padEnd(40, "x");
/** 자료의 합성 번호는 검증번호가 맞지 않아 응답 schema가 거절한다. 사업장마다 검증번호가 맞는 지어낸 번호로 바꾼다. */
export const NUMBERS = TEN_SHOPS.map((_, index) => withBusinessNumberCheckDigit(`${910_000_001 + index}0`));
export const OPEN_BID_NO = "E261204-000001-0";
/** 투찰 이력이 없어 운영자가 지역을 정해 줘야 하는 번호다. */
export const UNSEEN_NUMBER = withBusinessNumberCheckDigit("9200000010");

/** 운영자가 psql로 실행할 문장이다. 문서와 시험이 갈라지지 않게 운영 문서에서 읽는다. 문서의 `<!-- 표지 … -->` 바로 아래 SQL 블록이다. */
export function procedureSql(document: string, marker: string, numbers: readonly string[] = []): string {
  const text = readFileSync(resolve(repositoryRoot, document), "utf8");
  const block = new RegExp(`<!-- ${marker} .*?-->\\r?\\n\`\`\`sql\\r?\\n([\\s\\S]*?)\`\`\``).exec(text);
  return block![1]!.replaceAll(":'numbers'", `'${numbers.join(",")}'`);
}

export interface Running {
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

export async function withServer(work: (running: Running) => Promise<void>): Promise<void> {
  await ticketDatabase.withDatabase(async (database) => {
    const customer = await prepare(database);
    const runtime = await createApp({
      environment: parseEnvironment({
        NODE_ENV: "test", PORT: "0", CORS_ORIGINS: TEST_SERVER_ORIGIN, DATABASE_URL: database.apiUrl,
        BETTER_AUTH_SECRET: testAuthSecret, BETTER_AUTH_URL: TEST_SERVER_ORIGIN, GOOGLE_CLIENT_ID: "client-id", GOOGLE_CLIENT_SECRET: "client-secret",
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
          return cookieHeader([response.get("set-cookie") ?? []].flat());
        },
      });
    } finally {
      await runtime.shutdown();
    }
  });
  await ticketDatabase.expectOwnedContainersCleanedUp();
}

/** `set-cookie` 줄들을 다음 요청에 실을 `cookie` 한 줄로 만든다. */
export const cookieHeader = (setCookies: readonly string[]): string => setCookies.map((cookie) => cookie.split(";")[0]!).join("; ");

export const read = async (server: Server, cookie: string, path: string) => await request(server).get(path).set("cookie", cookie);

export const operationOf = (operationId: string): PublicHttpOperation => publicHttpOperationRegistry.find((entry) => entry.operationId === operationId)!;

/** 서버가 답하는 모든 읽기다. 새 읽기 operation이 생기면 저절로 든다. */
export const READS = publicHttpOperationRegistry.filter((operation) => operation.method === "get" && operation.implementationOwner === "server");

/** 모든 읽기를 차례로 불러 operation마다 상태 코드를 모은다. */
export async function readStatuses(server: Server, cookie: string, businessId: bigint): Promise<Readonly<Record<string, number>>> {
  const statuses: Record<string, number> = {};
  for (const operation of READS) statuses[operation.operationId] = (await read(server, cookie, pathOf(operation, sampleContext(businessId)))).status;
  return statuses;
}

export const sampleContext = (businessId: bigint): OperationSampleContext => ({
  samples: {
    supplierPartyId: 501n, organizationId: 1n, auctionAttemptId: 10_001n, auctionRevisionId: 20_001n, sidoCodeValueId: 411n, sigunguCodeValueId: 411n,
    eligibilityAreaCodeValueId: 411n, awardMethodCodeValueId: 1n, floorRate: "90.000", anchor: TICKET_NOW, roundSummaryBuildId: null,
    workspaceId: 1n, recentOrganizationAttemptIds: [], supplierAttemptIds: [],
  },
  workspaceId: 1n, counterpartWorkspaceId: 2n, businessIds: [businessId], supplierPartyIds: [501n], openAttemptId: 1n, openBidNo: OPEN_BID_NO,
  openAttemptIds: [1n, 2n, 3n, 4n, 5n, 6n],
  observationAttempts: Array.from({ length: 5 }, (_, index) => ({ attemptId: String(index + 2), revisionId: String(index + 1_002) })),
  snapshotBuildId: 1n, roundSummaryBuildId: 1n, today: "2026-12-06", yearAgo: "2025-12-07", month: "2026-12", monthYearAgo: "2026-01",
  valueCheckTargetId: 1n, collectionSourceId: 1n, firmRecordToken: "a".repeat(26),
});

export const pathOf = (operation: PublicHttpOperation, context: OperationSampleContext): string =>
  sampleRequestPath(operation, operationSamples[operation.operationId]!(context));

/** `app` 표마다 내용 전체의 요약이다. 줄 수만 세면 있는 줄을 고쳐 쓰는 저장을 놓친다. 로그인 표는 세션을 내주면 당연히 달라지므로 뺀다. */
export async function appContents(owner: TestSql): Promise<Record<string, string>> {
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

export const changedTables = (before: Record<string, string>, after: Record<string, string>): string[] =>
  Object.keys(after).filter((name) => before[name] !== after[name]);

/** 고객을 세거나 고르거나 견주는 조회의 답이다. 업체 목록과 전화할 업체에 붙는 고객의 자리는 업체 자료가 있는 그 기능의 시험이 본다. */
export async function customerSide({ server, api, owner, customer }: Running): Promise<Record<string, unknown>> {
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
    accountSeats: await operator("listOperatorSeats"),
    customerSeats: await operator("getOperatorAccountSeats"),
    warmedWorkspaces: await rows(splitWorkspacesQuery()),
    numberOwners: await rows(numberProfilesQuery([1n])),
    seatAccounts: await rows(seatAccountsQuery(TICKET_NOW)),
    valueTargets: [...await owner`select workspace_id::text, registered_business_id::text from app.learned_pick_value_target order by 1, 2`],
  };
}
