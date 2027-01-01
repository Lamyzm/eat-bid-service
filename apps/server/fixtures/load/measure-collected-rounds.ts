/**
 * @module 책임: mart build 뒤에 쌓인 수집이 늘 때 홈·소식·업체 조회가 얼마나 느려지는지 운영 크기의 합성 DB에서 HTTP로 잰다(ADR 0140, 0141).
 *
 * 쌓인 공고 수를 0에서 4만까지 늘려 가며 같은 요청을 보낸다. 합성 자료라 실제 업체와 공고가 들어 있지 않다. 컨테이너를 띄우고 몇 분 동안 디스크를
 * 쓰므로 `pnpm heavy`로 부른다.
 *
 * 쓰는 법: `bun fixtures/load/measure-collected-rounds.ts <결과 JSON 경로> [느린 문장 계획을 둘 폴더] [재기 시작할 단계 번호] [firms]` (apps/server에서). 단계 번호를
 * 주면 앞 단계는 수집만 쌓고 재지 않는다. 결과 파일에는 이번에 잰 단계만 남으므로 앞에서 잰 파일과 다른 경로를 준다. 끝에 `firms`를 적으면 업체와 학교
 * 상세의 조회만 잰다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

import { publicHttpOperationRegistry } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { createApp } from "../../src/bootstrap/create-app";
import { parseEnvironment } from "../../src/platform/config/environment";
import type { ObservedStatement } from "../../src/platform/database/managed-database";
import type { RegionTranslation } from "../../src/platform/database/round-summary/round-summary-basis";
import { roundSummaryRelation } from "../../src/platform/database/round-summary/round-summary-relation";
import { readRoundSummarySource } from "../../src/platform/database/round-summary/round-summary-source";
import { buildFirmRounds } from "../collected-rounds.fixture";
import { disposableDatabase, type DisposableDatabase, type TestSql } from "../disposable-database.fixture";
import { withBusinessNumberCheckDigit } from "../read-plan/operation-check";
import { createBareAccount } from "../auth-session.fixture";
import { signedInSessionAuthenticator, testSubject } from "../session-authenticator.fixture";
import { advanceAppIdentities } from "./synthetic-seed";

const [resultPath, planDirectory, firstMeasuredStep = "0", scope] = process.argv.slice(2);
const firmsOnly = scope === "firms";
const measureFrom = Number(firstMeasuredStep);
if (resultPath === undefined || !Number.isInteger(measureFrom) || (scope !== undefined && !firmsOnly)) {
  throw new Error("쓰는 법: bun fixtures/load/measure-collected-rounds.ts <결과 JSON 경로> [계획 폴더] [재기 시작할 단계 번호] [firms]");
}

const NOW = Temporal.Instant.from("2026-12-14T06:00:00Z");
const TODAY = "2026-12-14";
const ORIGIN = "http://localhost:3000";
const FIRST_TODAY = 2_019_964;
const RUNS = 20;
/** 여덟 번을 잰 뒤 이 시간이 지났으면 멈춘다. 한 번에 몇 초씩 걸리는 조회는 표본이 스물보다 적고, 그 p95는 가장 느린 값이다. 잰 횟수는 결과에 남긴다. */
const LONG_ENOUGH_MS = 40_000;

/**
 * build 뒤에 쌓인 수집이다. 앞 단계에 더해 간다. 결과는 오늘 개찰 공고이고 나머지는 상태가 그대로인 앞으로 열릴 공고다.
 *
 * 5시간과 하루는 build가 늦거나 실패한 경우다. 발행 수는 시간표대로다 — 결과는 5분마다, 새 공고는 10분마다라 5시간이면 90번, 하루면 새벽 대조를 더해 433번이다.
 * 공고 수는 많은 쪽으로 잡았다. 개찰은 낮 몇 시간에 몰리므로 5시간에도 하루 최대 결과가 모두 들어올 수 있고, 하루면 열린 공고 전부가 한 번씩 바뀐 것으로 본다.
 *
 * 마지막은 며칠 멈췄다가 켜진 뒤의 새벽 대조다. 지난 이레의 공고를 발행 하나로 다시 싣는다. 학교가 여는 닷새가 모두 최대였다고 보아 결과 4,037건씩 다섯 날이고,
 * 그 가운데 뒤의 사흘 치와, 앞의 이틀에서 유찰·취소로 끝났던 회차(여덟에 하나쯤)는 build에 결과가 없어 오늘 처음 나온 결과가 된다.
 * build가 한 주 내내 서지 못해 결과가 쌓인 경우와 양이 같다.
 */
const STEPS = [
  { name: "수집 없음", results: [0, 0], notices: [0, 0], publications: 0 },
  { name: "결과 700건", results: [0, 700], notices: [0, 0], publications: 5 },
  { name: "하루 최대 결과 4,037건", results: [700, 4_037], notices: [0, 0], publications: 55 },
  { name: "5시간 치(결과 4,037건, 공고 6,000건, 발행 90번)", results: [0, 0], notices: [0, 6_000], publications: 30 },
  { name: "하루 치(결과 4,037건, 공고 16,000건, 발행 433번)", results: [0, 0], notices: [6_000, 16_000], publications: 343 },
  { name: "멈춘 뒤 대조(지난 닷새 결과 20,185건을 발행 1번으로 더함)", results: [-20_185, 0], notices: [0, 0], publications: 1 },
] as const;

type Query = Readonly<Record<string, unknown>>;
interface Shape { readonly operationId: string; readonly path?: Query; readonly query?: Query }
/** 홈 첫 접속이 한꺼번에 보내는 조회다: 서버 렌더의 셋과 브라우저가 이어 부르는 칸들이다. */
const HOME: readonly Shape[] = [
  { operationId: "getMyHome", query: { include: ["region", "collected"] } },
  { operationId: "getMyWinnerRanking", query: { include: ["cumulative"] } },
  { operationId: "listMyBusinesses" },
  { operationId: "getIntakeStatus", query: { include: ["visible-through"] } },
  { operationId: "getIntakeRegionCounts", query: { include: ["collected"] } },
  { operationId: "listIntakeFeed", query: { include: ["collected"] } },
];
const OTHERS: readonly Shape[] = [
  { operationId: "listTodayIntake", query: { kind: "results" } },
  { operationId: "getMyResultPeriods", query: { include: ["won-amount", "near-miss", "points", "point-methods"] } },
  { operationId: "getMyAuctionLedger" },
  { operationId: "listMyAreaAwards" },
  { operationId: "listMyResultAuctions" },
  { operationId: "listOpeningDays" },
  { operationId: "getOpeningDay", path: { day: TODAY } },
  { operationId: "getMyOpeningDay", path: { day: TODAY } },
];
/**
 * 업체 회차를 읽는 조회와 학교의 지난 회차다. 업체는 투찰이 가장 많은 등록 업체(2년 1,500건쯤), 학교는 공고가 가장 많은 곳, 검색어는 모든 업체가 맞는 말이다.
 * 업체 회차 build에는 명단을 채운 투찰만 있어 build에서 읽는 줄은 운영보다 적다. 여기서는 수집이 쌓일 때 늘어나는 시간을 본다.
 */
const FIRMS: readonly Shape[] = [
  { operationId: "searchFirms", query: { q: "합성 업체", include: ["collected"] } },
  { operationId: "getFirmProfile", path: { supplierPartyId: "1" }, query: { period: "24m", include: ["top-details", "collected"] } },
  { operationId: "listFirmBids", path: { supplierPartyId: "1" }, query: { period: "24m", include: ["collected"] } },
  { operationId: "listOrganizationBidders", path: { organizationId: "1" }, query: { period: "24m", include: ["floor-split", "collected"] } },
  { operationId: "listOrganizationRounds", path: { organizationId: "1" }, query: { period: "24m", include: ["points", "collected"] } },
  { operationId: "listOrganizationRoundHistory", path: { organizationId: "1" } },
  { operationId: "listMyOrganizationBids", path: { organizationId: "1" } },
];

function urlOf(shape: Shape): string {
  const operation = publicHttpOperationRegistry.find((candidate) => candidate.operationId === shape.operationId);
  if (operation === undefined) throw new Error(`계약에 없는 operation이다: ${shape.operationId}`);
  const buildPath = operation.buildPath as (input: { readonly path: unknown; readonly query?: unknown }) => string;
  const path = shape.path ?? (operation.pathSchema.safeParse(undefined).success ? undefined : {});
  const query = shape.query ?? (operation.querySchema.safeParse(undefined).success ? undefined : {});
  return buildPath({ path, query });
}

async function runServer<A>(database: DisposableDatabase, observe: (statement: ObservedStatement) => void, work: (base: string) => Promise<A>): Promise<A> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: database.apiUrl }),
    clock: fixedClock(NOW),
    logWriter: (line) => { if (line.includes('"level":"error"')) console.error(line.slice(0, 500)); },
    sessionAuthenticator: signedInSessionAuthenticator,
    testOnlyStatementObserver: (_requestId, statement) => observe(statement),
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    return await work(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await runtime.shutdown();
  }
}

async function timed(base: string, shape: Shape): Promise<{ readonly milliseconds: number; readonly bytes: number }> {
  const started = performance.now();
  const response = await fetch(base + urlOf(shape), { headers: { origin: ORIGIN } });
  const body = await response.text();
  if (!response.ok) throw new Error(`${shape.operationId}: ${response.status} ${body.slice(0, 300)}`);
  return { milliseconds: performance.now() - started, bytes: body.length };
}

function summary(samples: readonly number[]) {
  const sorted = [...samples].sort((left, right) => left - right);
  const at = (ratio: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)] ?? 0);
  return { runs: sorted.length, p50: at(0.5), p95: at(0.95), max: at(1) };
}

/** 사업장 10곳을 등록하고 첫 사업장의 번호를 돌려준다. */
async function registerBusinesses({ owner, api }: DisposableDatabase): Promise<string> {
  await createBareAccount(api, testSubject.subject);
  const [account] = await owner<{ principal: string; workspace: string }[]>`
    select principal_id::text as principal, workspace_id::text as workspace from app.workspace_membership order by workspace_id desc limit 1`;
  if (account === undefined) throw new Error("작업공간이 없다");
  await owner`insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
    values (${account.workspace}::bigint, '2026-12-01T00:00:00Z', '2027-12-01T00:00:00Z', 'payment', ${account.principal}::bigint, '2026-12-01T00:00:00Z')`;
  for (let party = 1; party <= 10; party += 1) {
    const number = withBusinessNumberCheckDigit((1_000_000_000 + party * 37).toString());
    await owner`update core.code_value set code = ${number} where code_value_id = ${50_000 + party}`;
    await owner`with business as (
        insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
        values (${account.workspace}::bigint, ${number}, ${account.principal}::bigint) returning registered_business_id
      )
      insert into app.registered_business_eligibility_area (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
      select registered_business_id, 400 + area, ${account.principal}::bigint from business cross join generate_series(1, 5) area`;
  }
  const [first] = await owner<{ id: string }[]>`
    select min(registered_business_id)::text as id from app.registered_business where workspace_id = ${account.workspace}::bigint`;
  if (first === undefined) throw new Error("사업장이 없다");
  return first.id;
}

/** 공고 구간 하나를 새 개정본으로 수집해 발행 여러 개로 나눠 싣는다. 결과면 명단 40줄과 낙찰이 있고, 내 업체 10곳은 지난 회차와 같은 시도 셋에 같은 비율로 넣었다. */
async function collectStep(owner: TestSql, index: number, step: (typeof STEPS)[number]): Promise<void> {
  if (step.publications === 0) return;
  const resultFrom = FIRST_TODAY + step.results[0];
  const resultUntil = FIRST_TODAY + step.results[1];
  const noticeFrom = 2_024_001 + step.notices[0];
  const noticeUntil = 2_024_001 + step.notices[1];
  // 오늘보다 앞의 공고를 싣는 단계는 새벽 대조다. 앞의 이틀은 낙찰이면 이미 본 결과이고 뒤의 사흘은 멈춘 동안의 결과라 build에서 명단을 지운다.
  const past = step.results[0] < 0;
  const mode = past ? "daily-reconcile" : step.results[1] > 0 ? "poll-results" : "poll-open";
  // 단계마다 한 시간 안에 고르게 끝난다. 모두 지금(15:00)보다 앞이다.
  const finishedAt = past
    ? "timestamptz '2026-12-14 07:20+09'"
    : `timestamptz '2026-12-14 10:00+09' + (${index - 1} * 70 + publication * 60.0 / ${step.publications}) * interval '1 minute'`;
  if (past) await owner.unsafe(`
    set session_replication_role = replica;
    update measured_attempt set opened_at = timestamptz '2026-12-07 10:00+09' + ((attempt_id - ${resultFrom}) / 4037) * interval '1 day' + (attempt_id % 9) * interval '30 minutes'
     where attempt_id >= ${resultFrom} and attempt_id < ${resultUntil};
    update mart.org_round_summary set list_count = null, winner_supplier_party_id = null, result_visible_at = null
     where build_id = (select build_id from mart.build where mart_name = 'org_round_summary' and status = 'active')
       and auction_attempt_id >= ${resultFrom + 2 * 4_037} and auction_attempt_id < ${resultUntil};
    set session_replication_role = origin;
  `);
  await owner.unsafe(`
    set session_replication_role = replica;
    create temporary table collected as
      select a.*, 6000000 + a.attempt_id as revision_id, a.attempt_id < 2024001 as result, 1 + a.attempt_id % ${step.publications} as publication
        from measured_attempt a
       where (a.attempt_id >= ${resultFrom} and a.attempt_id < ${resultUntil}) or (a.attempt_id >= ${noticeFrom} and a.attempt_id < ${noticeUntil});
    insert into core.auction_revision (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status,
        title, announced_at, deadline_at, opened_at, base_amount, planned_amount, floor_rate, currency, roster_submission_count, source_roster_size, source_category_label, lineage_observed)
      overriding system value
      select c.revision_id, c.attempt_id, c.revision_id, c.revision_id, md5(c.revision_id::text) || md5('r'), r.display_bid_no, case when c.result then '낙찰' else '진행중' end, r.title,
             c.opened_at - interval '7 days', c.opened_at - interval '1 hour', c.opened_at, r.base_amount, case when c.result then r.base_amount * 0.998 end, r.floor_rate, 'KRW',
             case when c.result then 40 end, null, '육류', true
        from collected c join core.auction_revision r on r.auction_revision_id = c.attempt_id;
    insert into core.auction_organization (auction_revision_id, organization_id, role) select revision_id, organization_id, 'purchaser' from collected;
    insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
      select c.revision_id, link.code_value_id, link.role from collected c
        join core.auction_revision_code_value link on link.auction_revision_id = c.attempt_id + case when c.attempt_id < ${FIRST_TODAY} then 3000000 else 0 end;
    insert into core.bid_submission (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, submitted_at,
        amount, effective_amount, currency, bid_rate, rank, source_status_code_value_id, observed_roster_size, observation_id, supplier_label)
      select c.revision_id, c.attempt_id, c.opened_at, g, party, party, c.opened_at - interval '20 hours', 9000000 + g, null, 'KRW', (89.5 + g * 0.05)::numeric(15, 3), g + 1,
             1326, 40, c.revision_id, '합성 업체 ' || party
        from collected c cross join generate_series(0, 39) g
       cross join lateral (select case when g < 10 and c.sido_id <= 3 and (c.attempt_id * 31 + (g + 1) * 17) % 37 = 0 then g + 1 else 1000 + (c.attempt_id * 37 + g * 101) % 9000 end as party) entrant
       where c.result;
    insert into core.award_decision (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id, awarded_at,
        awarded_amount, currency, awarded_rate, runner_up_rate, source_status_code_value_id, observation_id)
      select revision_id, attempt_id, 10, party, party, opened_at, 9000000, 'KRW', 90.0, 90.1, 1326, revision_id
        from collected cross join lateral (select 1000 + (attempt_id * 37 + 1010) % 9000 as party) winner where result;
    insert into ingest.run (run_id, mode, status, build_sha, parser_version, workflow_name, started_at, ended_at, expected_count, captured_count, published_count, excluded_count)
      select md5('collected-run-${index}-' || publication)::uuid, '${mode}', 'published', repeat('a', 40), 'eat-v1', 'collected-${index}-' || publication,
             ${finishedAt} - interval '4 minutes', ${finishedAt}, count(*), count(*), count(*), 0
        from collected group by publication;
    insert into ingest.publication (publication_id, run_id, status, validated_at, activated_at, expected_count, normalized_count, published_count, canonical_fingerprint,
        projector_version, projected_member_count, projection_progressed_at)
      select md5('collected-publication-${index}-' || publication)::uuid, md5('collected-run-${index}-' || publication)::uuid, 'published', ${finishedAt} - interval '1 minute',
             ${finishedAt}, count(*), count(*), count(*), repeat('c', 64), 'projector-1', count(*), ${finishedAt}
        from collected group by publication;
    insert into ingest.publication_record (publication_id, normalized_record_id)
      select md5('collected-publication-${index}-' || publication)::uuid, revision_id from collected;
    drop table collected;
    set session_replication_role = origin;
  `);
}

/** 요청 하나가 보낸 문장을 같은 권한으로 다시 돌려, 오래 걸린 문장의 계획을 남긴다. */
async function slowStatements(database: DisposableDatabase, statements: readonly ObservedStatement[], label: string) {
  const session = postgres(database.apiUrl, { max: 1, prepare: false, connection: { work_mem: "16MB", effective_cache_size: "6GB" } as never });
  const slow: { milliseconds: number; head: string }[] = [];
  try {
    for (const [index, statement] of statements.entries()) {
      if (!/^\s*(\(?\s*select|with)\b/i.test(statement.text)) continue;
      const rows = await session.unsafe<{ "QUERY PLAN": string }[]>(`explain (analyze, buffers) ${statement.text}`, statement.parameters as never[]);
      const plan = rows.map((row) => row["QUERY PLAN"]).join("\n");
      const milliseconds = Number(/Execution Time: ([\d.]+) ms/.exec(plan)?.[1] ?? 0);
      const head = statement.text.replace(/\s+/g, " ").trim().slice(0, 110);
      if (milliseconds >= 50) slow.push({ milliseconds: Math.round(milliseconds), head });
      if (planDirectory !== undefined && milliseconds >= 50) writeFileSync(join(planDirectory, `${label}-${index}.txt`), `${head}\n\n${plan}\n`);
    }
  } finally {
    await session.end();
  }
  return slow.sort((left, right) => right.milliseconds - left.milliseconds).slice(0, 4);
}

/**
 * 쌓인 공고 전부의 지역을 core에서 읽는 데 드는 시간이다. 운영 build는 관측 코드를 그대로 실어 옮기지 않으므로 위 단계는 모두 옮기지 않는 경로다. 정부 체계의
 * build로 바꾸면 시도 17곳과 시군구 230곳의 대응을 공고마다 찾으므로 그 차이를 따로 잰다.
 */
async function regionTranslationCost(api: TestSql) {
  const handle = drizzle({ client: api });
  const source = await readRoundSummarySource(handle);
  if (source?.collected == null) throw new Error("함께 읽을 수집이 없다");
  const pairs = [...Array.from({ length: 17 }, (_, index) => index + 1), ...Array.from({ length: 230 }, (_, index) => index + 101)];
  const translation: RegionTranslation = {
    codeSchemeId: 9_999n, fromCodeValueIds: `{${pairs.join(",")}}`, toCodeValueIds: `{${pairs.map((id) => id + 90_000).join(",")}}`,
  };
  const ids = source.collected.auctionAttemptIds;
  const read = async (regionTranslation: RegionTranslation | null) => {
    const samples: number[] = [];
    for (let run = 0; run < RUNS; run += 1) {
      const started = performance.now();
      await handle.execute(sql`
        select count(summary.region_sido_code_value_id), count(summary.region_sigungu_code_value_id)
          from unnest(${ids}::bigint[]) attempt(auction_attempt_id)
         cross join ${roundSummaryRelation({ ...source, regionTranslation }).at(sql`attempt.auction_attempt_id`)} summary`);
      samples.push(performance.now() - started);
    }
    return summary(samples);
  };
  return { attempts: ids.split(",").length, asObserved: await read(null), translated: await read(translation) };
}

const log = (text: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${text}`);

await disposableDatabase({
  task: "1344-collected-volume",
  migrationApplyCount: 1,
  seed: async (owner) => {
    // 일회용 DB라 내구성을 끈다. 계획에 영향을 주는 설정은 운영(`infra/base/app.yaml`)과 맞춘다. JIT는 API 연결에서 끄므로(#1362) 여기서도 끈다. 공유 버퍼는 다시 띄워야 바뀌어 기본 128MB(운영 2GB)다.
    for (const setting of ["fsync = off", "synchronous_commit = off", "full_page_writes = off", "max_wal_size = '8GB'", "maintenance_work_mem = '512MB'", "work_mem = '16MB'",
      "effective_cache_size = '6GB'", "jit = off"]) await owner.unsafe(`alter system set ${setting}`);
    await owner`select pg_reload_conf()`;
    log("자료를 채운다");
    await owner.unsafe(readFileSync(join(import.meta.dir, "collected-rounds-volume.sql"), "utf8"));
    log("통계를 만든다");
    // 병렬 vacuum은 공유 메모리를 작업 메모리만큼 잡는데 컨테이너의 공유 메모리는 64MB다.
    await owner.unsafe("vacuum (analyze, parallel 0)");
  },
}).withDatabase(async (database) => {
  const owner = database.owner;
  await advanceAppIdentities(owner);
  // 자료를 심는 도구는 build를 바로 활성으로 바꾸므로 제약 trigger를 끈다. 운영의 전환 순서는 여기서 보지 않는다.
  await owner.unsafe("set session_replication_role = replica");
  await buildFirmRounds(owner, { readAt: "2026-12-13T21:36:00+09:00", activatedAt: "2026-12-13T21:50:00+09:00" });
  await owner.unsafe("set session_replication_role = origin");
  await owner.unsafe("vacuum (analyze, parallel 0) mart.firm_round_entry");
  const businessId = await registerBusinesses(database);
  // 성적 화면이 보내는 지난 1년 장부다.
  const businessLedger: Shape = {
    operationId: "getBusinessAuctionLedger", path: { businessId }, query: { fromMonth: "2026-01", throughMonth: "2026-12", include: "before-pass" },
  };
  const [size] = await owner<{ size: string }[]>`select pg_size_pretty(pg_database_size(current_database())) as size`;
  const report: Record<string, unknown> = { now: NOW.toString(), databaseSize: size?.size, steps: [] };
  for (const [index, step] of STEPS.entries()) {
    await collectStep(owner, index, step);
    log(step.name);
    if (index < measureFrom) continue;
    const measured: Record<string, unknown> = {};
    // 서버를 다시 띄워 재사용 없이 잰다. 연결만 미리 맺고 홈의 조회를 한꺼번에 보낸다. 다른 화면의 조회는 아래에서 하나씩 잰다.
    const [fresh, freshEach]: [number[], Record<string, number[]>] = [[], {}];
    for (let run = 0; run < RUNS && !firmsOnly; run += 1) {
      await runServer(database, () => undefined, async (base) => {
        await timed(base, { operationId: "listMyBusinesses" });
        const started = performance.now();
        await Promise.all(HOME.map(async (shape) => { (freshEach[shape.operationId] ??= []).push((await timed(base, shape)).milliseconds); }));
        fresh.push(performance.now() - started);
      });
    }
    if (!firmsOnly) measured["홈 첫 접속(재사용 없음, 한꺼번에)"] = summary(fresh);
    log("  재사용 없이 잰 것을 끝냈다");
    for (const [operationId, samples] of Object.entries(freshEach)) measured[`  재사용 없음 ${operationId}`] = summary(samples);
    // 업체 찾기는 계정마다 하루 횟수가 있어 단계가 쌓이면 429가 된다.
    await owner`delete from app.firm_search_usage`;
    const statements: ObservedStatement[] = [];
    let recording = false;
    await runServer(database, (statement) => { if (recording) statements.push(statement); }, async (base) => {
      const together: number[] = [];
      await Promise.all(HOME.map((shape) => timed(base, shape)));
      for (let run = 0; run < RUNS && !firmsOnly; run += 1) {
        const started = performance.now();
        await Promise.all(HOME.map((shape) => timed(base, shape)));
        together.push(performance.now() - started);
      }
      if (!firmsOnly) measured["홈 다시 접속(한꺼번에)"] = summary(together);
      for (const shape of firmsOnly ? FIRMS : [...HOME, ...OTHERS, businessLedger, ...FIRMS]) {
        statements.length = 0;
        recording = true;
        // 홈을 여러 번 부른 서버의 첫 요청이라 닫힌 달 장부처럼 서버가 재사용하는 것이 이미 있다. 첫 접속 값이 아니다.
        const first = await timed(base, shape);
        recording = false;
        const sent = [...statements];
        await timed(base, shape);
        const samples: number[] = [];
        const started = performance.now();
        for (let run = 0; run < RUNS && (run < 8 || performance.now() - started < LONG_ENOUGH_MS); run += 1) samples.push((await timed(base, shape)).milliseconds);
        measured[shape.operationId] = {
          ...summary(samples), first: Math.round(first.milliseconds), kb: Math.round(first.bytes / 102.4) / 10, statements: sent.length,
          slow: await slowStatements(database, sent, `${index}-${shape.operationId}`),
        };
      }
    });
    (report.steps as unknown[]).push({ step: step.name, measured });
    writeFileSync(resultPath, `${JSON.stringify(report, null, 1)}\n`);
  }
  report.regionTranslation = await regionTranslationCost(database.api);
  writeFileSync(resultPath, `${JSON.stringify(report, null, 1)}\n`);
});
log("끝");
