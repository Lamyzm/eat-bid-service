/**
 * @module 책임: 부하 시험용 일회용 DB에 합성 계정 N개(로그인 세션·작업공간·등록 사업장·이용권·관심 지역)를 심고, 계정마다 k6가 보낼
 * operation 요청(경로·본문)과 서명된 세션 쿠키를 `plan.json`으로 쓴다(ADR 0125 결정 5).
 *
 * 경로는 손으로 적지 않고 contracts operation의 `buildPath`로 만든다(AGENTS 19). 대표 요청 모양은 PR 검사와 같은
 * `operation-samples.ts`를 쓴다 — 부하 시험과 PR 검사가 같은 요청을 재야 두 결과를 맞댈 수 있다.
 *
 * 운영 DB에 붙지 않는다. 연결 주소가 운영 서비스 이름이면 시작하지 않는다.
 *
 * 쓰는 법: `bun fixtures/load/load-plan.ts <owner DB URL> <plan.json 경로>`
 * 환경: `BETTER_AUTH_SECRET`(서버와 같은 값), `LOAD_ACCOUNTS`(기본 1000), `LOAD_NOW`(표본 "지금", 기본 DB의 최신 개찰 시각).
 */
import { createHmac, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { effectiveOperationBudget, publicHttpOperationRegistry } from "@eatbid/contracts";
import { systemClock, Temporal } from "@eatbid/domain";

import { DrizzleAccountRepository } from "../../src/modules/account/infrastructure/drizzle/drizzle-account-repository";
import { seatAccount } from "../account-seats.fixture";
import { readPlanSamples } from "../read-plan/plan-samples";
import { operationSamples, type OperationSampleContext } from "../read-plan/operation-samples";
import { isMeasuredRead, withBusinessNumberCheckDigit } from "../read-plan/operation-check";

const [ownerUrl, outFile] = process.argv.slice(2);
if (ownerUrl === undefined || outFile === undefined) throw new Error("쓰는 법: bun fixtures/load/load-plan.ts <owner DB URL> <plan.json>");
// 운영 DB 서비스(`postgres.eatbid.svc`)나 운영 host에 붙는 것을 막는다. 부하 시험의 DB는 늘 일회용이다.
if (/postgres\.eatbid(\.svc)?|eatbid-prod/.test(ownerUrl) && process.env.LOAD_ALLOW_SERVICE_NAME !== "disposable") {
  throw new Error("운영 DB처럼 보이는 주소다. 일회용 DB면 LOAD_ALLOW_SERVICE_NAME=disposable로 분명히 한다");
}
const secret = process.env.BETTER_AUTH_SECRET;
if (secret === undefined || secret.length < 32) throw new Error("BETTER_AUTH_SECRET(32자 이상, 서버와 같은 값)이 필요하다");
const accountCount = Number(process.env.LOAD_ACCOUNTS ?? "1000");

/** better-call `signCookieValue`와 같은 서명이다(HMAC-SHA256, base64, URL 인코딩). */
function signedSessionCookie(token: string): string {
  const signature = createHmac("sha256", secret!).update(token).digest("base64");
  return encodeURIComponent(`${token}.${signature}`);
}

/** 사업장 수 분포다. 기획 기준(계정당 업체 10곳 이상)을 무겁게 반영해 넷 중 하나는 10곳, 나머지는 1~5곳이다. */
function businessCountFor(index: number): number {
  return index % 4 === 0 ? 10 : 1 + (index % 5);
}

const sql = postgres(ownerUrl, { max: 4, onnotice: () => undefined });
const repository = new DrizzleAccountRepository(drizzle({ client: sql }));
try {
  const samples = await readPlanSamples(sql);
  const now = process.env.LOAD_NOW === undefined ? samples.anchor : Temporal.Instant.from(process.env.LOAD_NOW);
  const nowText = now.toString();
  const firms = await sql<{ supplier: string; number: string }[]>`
    select s.supplier_party_id::text as supplier, v.code as number
      from (select supplier_party_id, count(*) as awards from core.award_decision group by supplier_party_id order by count(*) desc limit 3000) busy
      join core.supplier_party s on s.supplier_party_id = busy.supplier_party_id
      join core.code_value v on v.code_value_id = s.business_number_code_value_id
     where v.code ~ '^[0-9]{10}$'
     order by busy.awards desc, s.supplier_party_id`;
  // 합성 자료(읽기 계획 검사의 1/100 표본)로 하네스를 확인할 때만 쓴다. 합성 사업자번호는 검증번호가 맞지 않아 응답 schema가 500으로 닫는다.
  if (process.env.LOAD_FIX_CHECK_DIGITS === "synthetic") {
    for (const firm of firms) {
      const valid = withBusinessNumberCheckDigit(firm.number);
      await sql`update core.code_value set code = ${valid}
                 where code_value_id = (select business_number_code_value_id from core.supplier_party where supplier_party_id = ${firm.supplier}::bigint)`;
      firm.number = valid;
    }
    await sql`update core.auction_revision r set display_bid_no = 'E261205-' || lpad((r.auction_attempt_id % 1000000)::text, 6, '0') || '-0'
               where r.auction_attempt_id in (select auction_attempt_id from mart.open_auction_snapshot)`;
  }
  const areas = await sql<{ id: string }[]>`
    select c.code_value_id::text as id
      from mart.open_auction_snapshot i
      join mart.build b on b.build_id = i.build_id and b.status = 'active'
      join core.auction_revision r on r.auction_attempt_id = i.auction_attempt_id
      join core.auction_revision_code_value c on c.auction_revision_id = r.auction_revision_id and c.role = 'eligibility_area'
     group by c.code_value_id order by count(*) desc limit 40`;
  const open = await sql<{ attempt: string; bid_no: string; build: string }[]>`
    select i.auction_attempt_id::text as attempt, r.display_bid_no as bid_no, i.build_id::text as build
      from mart.open_auction_snapshot i
      join mart.build b on b.build_id = i.build_id and b.status = 'active'
      join lateral (select display_bid_no from core.auction_revision r
                     where r.auction_attempt_id = i.auction_attempt_id order by r.observation_id desc limit 1) r on true
     where r.display_bid_no ~ '^E[0-9]{6}-[0-9]{6}-[0-9]{1,3}$'
     order by i.auction_attempt_id limit 200`;
  if (firms.length === 0 || areas.length === 0 || open.length === 0) throw new Error("업체·지역·열린 공고 표본이 없다 — 운영 크기 표본을 먼저 복원한다");
  const observed = await sql<{ attempt: string; revision: string }[]>`
    select summary.auction_attempt_id::text as attempt, summary.auction_revision_id::text as revision
      from mart.org_round_summary summary
     where summary.build_id = ${(samples.roundSummaryBuildId ?? 0n).toString()}::bigint
       and summary.organization_id = ${samples.organizationId.toString()}::bigint
     order by summary.opened_at desc limit 20`;

  const kst = now.toZonedDateTimeISO("Asia/Seoul").toPlainDate();
  const accounts: unknown[] = [];
  const firmRecordToken = "a".repeat(26);
  for (let index = 0; index < accountCount; index += 1) {
    const userId = `load-user-${index}`;
    const token = randomBytes(24).toString("base64url");
    await sql`insert into app.auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt")
              values (${userId}, ${`부하 사용자 ${index}`}, ${`load-${index}@eatbid.local`}, true, now(), now())`;
    await sql`insert into app.auth_session (id, "expiresAt", token, "createdAt", "updatedAt", "userId")
              values (${`load-session-${index}`}, now() + interval '7 days', ${token}, now(), now(), ${userId})`;
    // 계정·작업공간은 서버의 첫 진입과 같은 저장소로 만든다. 부하 시험이 계정 초기화의 불변식을 따로 적지 않게 한다(ADR 0032 §2·§8).
    const resolved = await repository.initializeAccount({ subject: userId, workspaceName: `부하 계정 ${index}` });
    const account = { principal: resolved.principalId.toString(), workspace: resolved.workspace.workspaceId.toString() };
    await sql`insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
              values (${account.workspace}::bigint, ${nowText}::timestamptz - interval '30 days', ${nowText}::timestamptz + interval '300 days',
                      'payment', ${account.principal}::bigint, ${nowText}::timestamptz - interval '30 days')`;
    // 투찰 기록 링크는 로그인 없이 모두가 같은 주소를 연다. 만든 사람이 있어야 해서 첫 계정이 하나를 만든다.
    if (index === 0) {
      await sql`insert into app.firm_record_link (supplier_party_id, token, expires_at, created_at, created_by_principal_id)
                values (${samples.supplierPartyId.toString()}::bigint, ${firmRecordToken}, ${nowText}::timestamptz + interval '90 days',
                        ${nowText}::timestamptz, ${account.principal}::bigint)`;
    }
    const myAreas = [0, 1, 2, 3, 4].map((offset) => areas[(index + offset) % areas.length]!.id);
    await sql`insert into app.workspace_region_preference (workspace_id, confirmed_by_principal_id) values (${account.workspace}::bigint, ${account.principal}::bigint)`;
    for (const area of myAreas) {
      await sql`insert into app.workspace_region_preference_area (workspace_id, code_value_id) values (${account.workspace}::bigint, ${area}::bigint)`;
    }
    await seatAccount(sql as never, { workspaceId: account.workspace, principalId: account.principal, areaCodeValueIds: myAreas });
    const businessIds: bigint[] = [];
    const supplierPartyIds: bigint[] = [];
    for (let slot = 0; slot < businessCountFor(index); slot += 1) {
      const firm = firms[(index * 7 + slot) % firms.length]!;
      const [row] = await sql<{ id: string }[]>`
        insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
        values (${account.workspace}::bigint, ${firm.number}, ${account.principal}::bigint) returning registered_business_id::text as id`;
      businessIds.push(BigInt(row!.id));
      supplierPartyIds.push(BigInt(firm.supplier));
      for (const area of myAreas) {
        await sql`insert into app.registered_business_eligibility_area (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
                  values (${row!.id}::bigint, ${area}::bigint, ${account.principal}::bigint)`;
      }
    }
    const chosen = open[index % open.length]!;
    const context: OperationSampleContext = {
      samples,
      workspaceId: BigInt(account.workspace),
      counterpartWorkspaceId: BigInt(account.workspace),
      businessIds,
      supplierPartyIds,
      openAttemptId: BigInt(chosen.attempt),
      openAttemptIds: open.slice(0, 100).map((notice) => BigInt(notice.attempt)),
      openBidNo: chosen.bid_no,
      observationAttempts: observed.map((row) => ({ attemptId: row.attempt, revisionId: row.revision })),
      snapshotBuildId: BigInt(chosen.build),
      roundSummaryBuildId: samples.roundSummaryBuildId ?? 1n,
      today: kst.toString(),
      yearAgo: kst.subtract({ years: 1 }).add({ days: 1 }).toString(),
      month: kst.toPlainYearMonth().toString(),
      monthYearAgo: kst.toPlainYearMonth().subtract({ months: 11 }).toString(),
      valueCheckTargetId: 1n,
      collectionSourceId: 1n,
      firmRecordToken,
    };
    const requests: Record<string, { method: string; path: string; body?: unknown }> = {};
    for (const operation of publicHttpOperationRegistry) {
      const sample = operationSamples[operation.operationId];
      if (!isMeasuredRead(operation) || sample === undefined || operation.route.resource === "operator") continue;
      const shape = sample(context);
      const buildPath = operation.buildPath as (input: { readonly path: unknown; readonly query?: unknown }) => string;
      const path = shape.path ?? (operation.pathSchema.safeParse(undefined).success ? undefined : {});
      const query = shape.query ?? (operation.querySchema.safeParse(undefined).success ? undefined : {});
      requests[operation.operationId] = { method: operation.method.toUpperCase(), path: buildPath({ path, query }), ...(shape.body === undefined ? {} : { body: shape.body }) };
    }
    accounts.push({ cookie: signedSessionCookie(token), requests });
  }
  // k6가 operation마다 p95 문턱을 걸 수 있게 등급 기준을 함께 싣는다. 기준의 원천은 contracts 선언 하나다.
  const budgets = Object.fromEntries(publicHttpOperationRegistry.map((operation) => {
    const budget = effectiveOperationBudget(operation.operationId);
    return [operation.operationId, { tier: budget.tier, p95Milliseconds: budget.serverP95 }];
  }));
  writeFileSync(outFile, JSON.stringify({ generatedAt: systemClock.now().toString(), now: nowText, budgets, accounts }));
  console.log(`계정 ${accountCount}개와 요청 계획을 ${outFile}에 썼다.`);
} finally {
  await sql.end();
}
