/**
 * @module 책임: 읽기 계획 검사의 합성 DB에서 실제 서버(`createApp`)를 띄워 읽기 operation마다 대표 요청을 HTTP로 보내고, 요청이 보낸
 * SQL 수와 추정 읽는 행을 operation 성능 기준(ADR 0125)과 맞대 위반·낡은 허용·빠진 대표 요청을 가른다.
 *
 * reader 단위 계획 검사(plan-check.ts)가 "모양"을 본다면 이 검사는 operation 하나의 "합"을 본다. 같은 통계·같은 planner 설정이면
 * 두 값 모두 결정적이라 PR마다 흔들리지 않는다. 지연은 여기서 재지 않는다(부하 시험의 몫, ADR 0125 결정 5).
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import request from "supertest";
import {
  effectiveOperationBudget,
  operationBudgetTiers,
  operationBudgets,
  publicHttpOperationRegistry,
  type PublicHttpOperation,
} from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { createApp } from "../../src/bootstrap/create-app";
import { parseEnvironment } from "../../src/platform/config/environment";
import type { ObservedStatement } from "../../src/platform/database/managed-database";
import type { DisposableDatabase } from "../disposable-database.fixture";
import { seatAccount } from "../account-seats.fixture";
import { createBareAccount } from "../auth-session.fixture";
import { signedInSessionAuthenticator, testSubject } from "../session-authenticator.fixture";
import type { PlanCapture } from "./plan-capture";
import { estimatedRowsRead } from "./plan-rows";
import { forgetGivenValues, givenNumberCount, lastDisplayRecordId, openValueNotices, renumberNotice } from "./open-value-notices";
import { readPlanSamples } from "./plan-samples";
import { operationSamples, sampleRequestPath, type OperationSampleContext } from "./operation-samples";

/**
 * 합성 사업자번호(`1000000000 + n × 37`)는 검증번호가 맞지 않아 응답 schema가 500으로 닫는다. 검사용 계정에 쓰는 업체만 앞 아홉 자리를
 * 두고 검증번호를 다시 셈해 고친다(국세청 가중치 1·3·7·1·3·7·1·3·5).
 */
export function withBusinessNumberCheckDigit(number: string): string {
  const digits = number.slice(0, 9).split("").map(Number);
  const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = digits.reduce((total, digit, index) => total + digit * (weights[index] ?? 0), 0);
  sum += Math.floor(((digits[8] ?? 0) * 5) / 10);
  return `${number.slice(0, 9)}${(10 - (sum % 10)) % 10}`;
}

/** POST로 보내지만 body가 길어 POST일 뿐인 읽기다. 쓰기 operation은 첫 구현에서 측정하지 않는다(ADR 0125 결정 3). */
const postReads = new Set(["previewRegionCoverage", "findMyBidObservations"]);

/**
 * 사업장 값을 내는 operation이다. 대표 요청이 번호를 하나도 정하지 않았으면 값 경로를 재지 못한 것이라 실패로 본다. 열린 공고가 없는 자료로 재서 상한을
 * 넘는 것을 놓친 적이 있다(#1594).
 */
const valueOperations = new Set([
  "getMyBidBoard", "getMyNoticeValues", "listMyNoticeValueStates", "getMyAuctionBidValues", "getMyAuctionOutcome", "getMyBusinessBidValue",
]);

export function isMeasuredRead(operation: PublicHttpOperation): boolean {
  return operation.method === "get" || postReads.has(operation.operationId);
}

export interface OperationMeasurement {
  readonly operationId: string;
  readonly tier: string;
  readonly status: number;
  readonly statements: number;
  readonly estimatedRowsRead: number;
  readonly maxStatements: number;
  readonly maxEstimatedRowsRead: number;
  /** 가장 많이 읽는 문장 머리. 넘었을 때 어디를 고칠지 보인다. */
  readonly heaviest: string;
}

export interface OperationCheckReport {
  readonly measurements: readonly OperationMeasurement[];
  readonly violations: readonly string[];
  readonly staleExceedances: readonly string[];
  readonly failures: readonly string[];
}

/**
 * 검사용 계정 하나를 만든다: 로그인 주체의 계정·작업공간은 저장소로 만들고, 운영자 권한·이용권·등록 사업장 10곳은
 * owner 연결로 넣는다. 사업장은 낙찰이 많은 업체부터라 장부·오늘 판이 가장 무거운 쪽을 탄다(업체 10곳 기준, 기획).
 */
async function prepareAccount(database: DisposableDatabase, now: Temporal.Instant): Promise<{
  readonly counterpartWorkspaceId: bigint;
  readonly principalId: bigint;
  readonly workspaceId: bigint;
  readonly businessIds: readonly bigint[];
  readonly supplierPartyIds: readonly bigint[];
}> {
  const owner = database.owner;
  // 합성 자료는 app 표에 ID를 직접 넣었다(`overriding system value`). identity가 그 뒤로 넘어가지 않으면 서버의 첫 INSERT가 키 충돌로 503이 된다.
  await owner.unsafe(`
    do $$ declare c record; begin
      for c in select n.nspname, t.relname, a.attname from pg_attribute a
                 join pg_class t on t.oid = a.attrelid join pg_namespace n on n.oid = t.relnamespace
                where a.attidentity <> '' and n.nspname = 'app' and t.relkind = 'r' loop
        execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce((select max(%I) from %I.%I), 0) + 1, false)',
                       c.nspname || '.' || c.relname, c.attname, c.attname, c.nspname, c.relname);
      end loop;
    end $$`);
  await createBareAccount(database.api, testSubject.subject);
  const [account] = await owner<{ principal: string; workspace: string }[]>`
    select m.principal_id::text as principal, m.workspace_id::text as workspace
      from app.workspace_membership m order by m.workspace_id desc limit 1`;
  if (account === undefined) throw new Error("첫 진입 뒤 작업공간 구성원이 없다");
  const nowText = now.toString();
  await owner`insert into app.operator_grant (principal_id, granted_by_principal_id, reason)
              values (${account.principal}::bigint, ${account.principal}::bigint, 'operation 성능 검사')`;
  await owner`insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
              values (${account.workspace}::bigint, ${nowText}::timestamptz - interval '30 days', ${nowText}::timestamptz + interval '300 days',
                      'payment', ${account.principal}::bigint, ${nowText}::timestamptz - interval '30 days')`;
  const firms = await owner<{ supplier: string; number: string }[]>`
    select s.supplier_party_id::text as supplier, v.code as number
      from (select supplier_party_id, count(*) as awards from core.award_decision group by supplier_party_id order by count(*) desc, supplier_party_id limit 10) busy
      join core.supplier_party s on s.supplier_party_id = busy.supplier_party_id
      join core.code_value v on v.code_value_id = s.business_number_code_value_id
     order by busy.awards desc, s.supplier_party_id`;
  for (const firm of firms) {
    const valid = withBusinessNumberCheckDigit(firm.number);
    await owner`update core.code_value set code = ${valid}
                 where code_value_id = (select business_number_code_value_id from core.supplier_party where supplier_party_id = ${firm.supplier}::bigint)`;
    firm.number = valid;
  }
  // 사업장마다 넣을 지역을 둔다. 오늘 판·지역 화면은 지역이 없는 사업장을 빈 판으로 끝내므로, 열린 공고가 가장 많은 참가제한지역 다섯을 준다.
  const areas = await owner<{ id: string }[]>`
    select c.code_value_id::text as id
      from mart.open_auction_snapshot i
      join mart.build b on b.build_id = i.build_id and b.status = 'active'
      join core.auction_revision r on r.auction_attempt_id = i.auction_attempt_id
      join core.auction_revision_code_value c on c.auction_revision_id = r.auction_revision_id and c.role = 'eligibility_area'
     group by c.code_value_id order by count(*) desc, c.code_value_id limit 5`;
  // 오늘 판은 확정된 관심 지역이 없으면 빈 판으로 끝난다. 사업장 지역과 같은 다섯을 확정해 둔다.
  await owner`insert into app.workspace_region_preference (workspace_id, confirmed_by_principal_id)
              values (${account.workspace}::bigint, ${account.principal}::bigint)`;
  for (const area of areas) {
    await owner`insert into app.workspace_region_preference_area (workspace_id, code_value_id) values (${account.workspace}::bigint, ${area.id}::bigint)`;
  }
  // 값은 계정의 자리에 열린 공고에만 나온다(ADR 0156). 같은 다섯 지역의 자리에 넣는다.
  await seatAccount(owner, { workspaceId: account.workspace, principalId: account.principal, areaCodeValueIds: areas.map((area) => area.id) });
  const businessIds: bigint[] = [];
  for (const firm of firms) {
    const [row] = await owner<{ id: string }[]>`
      insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
      values (${account.workspace}::bigint, ${firm.number}, ${account.principal}::bigint) returning registered_business_id::text as id`;
    if (row === undefined) continue;
    businessIds.push(BigInt(row.id));
    for (const area of areas) {
      await owner`insert into app.registered_business_eligibility_area (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
                  values (${row.id}::bigint, ${area.id}::bigint, ${account.principal}::bigint)`;
    }
  }
  // 같은 공고에 함께 넣은 다른 고객이 있어야 운영자 "함께 넣은 고객" 화면이 줄을 낸다. 둘째로 바쁜 업체를 둘째 작업공간에 둔다.
  const [counterpart] = await owner<{ id: string }[]>`
    insert into app.workspace (name) values ('operation 성능 검사 상대') returning workspace_id::text as id`;
  const second = firms[1];
  if (counterpart !== undefined && second !== undefined) {
    await owner`insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
                values (${counterpart.id}::bigint, ${second.number}, ${account.principal}::bigint)`;
  }
  return {
    counterpartWorkspaceId: BigInt(counterpart?.id ?? "0"),
    principalId: BigInt(account.principal),
    workspaceId: BigInt(account.workspace),
    businessIds,
    supplierPartyIds: firms.map((firm) => BigInt(firm.supplier)),
  };
}

async function sampleContext(database: DisposableDatabase, account: Awaited<ReturnType<typeof prepareAccount>>, now: Temporal.Instant): Promise<OperationSampleContext> {
  const samples = await readPlanSamples(database.api);
  const owner = database.owner;
  // 사업장 값이 나오는 공고다. 마감 전이고 하한 90%이며 계정의 자리에 열린다.
  const openNotices = await owner<{ attempt: string; build: string }[]>`
    select i.auction_attempt_id::text as attempt, i.build_id::text as build
      from mart.open_auction_snapshot i
      join mart.build b on b.build_id = i.build_id and b.status = 'active'
     where i.closes_at > ${now.toString()}::timestamptz and i.floor_rate = 90.000 and i.base_amount is not null
       and exists (select 1 from core.auction_revision_code_value c
                     join app.account_seat seat on seat.region_code_value_id = c.code_value_id and seat.workspace_id = ${account.workspaceId.toString()}::bigint
                    where c.auction_revision_id = i.terms_revision_id and c.role = 'eligibility_area')
     order by i.auction_attempt_id limit 100`;
  const [open] = openNotices;
  if (open === undefined) throw new Error("계정의 자리에 열린 하한 90% 공고가 없다");
  // 확장은 eaT 공고번호(`E######-######-#`)로 묻는다. 합성 공고번호는 그 꼴이 아니라 고른 공고 하나만 고친다.
  const bidNo = `E261205-${open.attempt.padStart(6, "0").slice(-6)}-0`;
  await renumberNotice(owner, { ...open, bidNo });
  const [source] = await owner<{ id: string | null }[]>`select min(collection_source_id)::text as id from ingest.collection_source`;
  const valueCheck = await owner<{ id: string }[]>`
    insert into app.value_check_target (business_number, supplier_party_id, reason, added_at, added_by_principal_id)
    select v.code, s.supplier_party_id, 'operation 성능 검사', ${now.toString()}::timestamptz, ${account.principalId.toString()}::bigint
      from core.supplier_party s join core.code_value v on v.code_value_id = s.business_number_code_value_id
     where s.supplier_party_id = ${samples.supplierPartyId.toString()}::bigint
    returning value_check_target_id::text as id`;
  // 공개 기록은 열려 있는 링크가 있어야 본문까지 읽는다. 없는 값으로 재면 404만 재게 된다.
  const firmRecordToken = "a".repeat(26);
  await owner`
    insert into app.firm_record_link (supplier_party_id, token, expires_at, created_at, created_by_principal_id)
    values (${samples.supplierPartyId.toString()}::bigint, ${firmRecordToken}, ${now.toString()}::timestamptz + interval '90 days',
            ${now.toString()}::timestamptz, ${account.principalId.toString()}::bigint)`;
  // 학교 판이 한 번에 보내는 회차 묶음이다. 활성 회차 요약 build에 든 이 기관 회차 중 최근 20개를 쓴다.
  const observed = await owner<{ attempt: string; revision: string }[]>`
    select summary.auction_attempt_id::text as attempt, summary.auction_revision_id::text as revision
      from mart.org_round_summary summary
     where summary.build_id = ${(samples.roundSummaryBuildId ?? 0n).toString()}::bigint
       and summary.organization_id = ${samples.organizationId.toString()}::bigint
     order by summary.opened_at desc limit 20`;
  const kst = now.toZonedDateTimeISO("Asia/Seoul").toPlainDate();
  const yearAgo = kst.subtract({ years: 1 }).add({ days: 1 });
  return {
    samples,
    workspaceId: account.workspaceId,
    counterpartWorkspaceId: account.counterpartWorkspaceId,
    businessIds: account.businessIds,
    supplierPartyIds: account.supplierPartyIds,
    openAttemptId: BigInt(open.attempt),
    openAttemptIds: openNotices.map((notice) => BigInt(notice.attempt)),
    openBidNo: bidNo,
    observationAttempts: observed.map((row) => ({ attemptId: row.attempt, revisionId: row.revision })),
    snapshotBuildId: BigInt(open.build),
    roundSummaryBuildId: samples.roundSummaryBuildId ?? 1n,
    today: kst.toString(),
    yearAgo: yearAgo.toString(),
    month: kst.toPlainYearMonth().toString(),
    monthYearAgo: kst.toPlainYearMonth().subtract({ months: 11 }).toString(),
    valueCheckTargetId: BigInt(valueCheck[0]?.id ?? "1"),
    collectionSourceId: BigInt(source?.id ?? "1"),
    firmRecordToken,
  };
}

function statementHead(statement: ObservedStatement): string {
  return statement.text.replace(/\s+/g, " ").trim().slice(0, 120);
}

const explainable = (text: string): boolean => /^\s*(\(?\s*select|with)\b/i.test(text);

/** 대표 요청이 쓰는 계정과 표본이다. DB 하나에 한 번만 만든다. */
export async function prepareOperationContext(database: DisposableDatabase, now: Temporal.Instant): Promise<OperationSampleContext> {
  const account = await prepareAccount(database, now);
  await openValueNotices(database.owner, { supplierPartyIds: account.supplierPartyIds, now });
  return sampleContext(database, account, now);
}

export async function runOperationCheck(input: {
  readonly database: DisposableDatabase;
  readonly context: OperationSampleContext;
  readonly capture: PlanCapture;
  readonly relationRows: ReadonlyMap<string, number>;
  /** 합성 자료의 "지금"이다. 수집 스냅숏이 2026-12-06 0시에 끝나므로 그 직전 낮으로 둔다. */
  readonly now: Temporal.Instant;
}): Promise<OperationCheckReport> {
  const byRequest = new Map<string, ObservedStatement[]>();
  const verbose = process.env.OPERATION_VERBOSE === undefined ? undefined : new RegExp(process.env.OPERATION_VERBOSE);
  // 실패한 요청의 원인을 보고에 싣는다. 오류 줄만 모은다 — 요청마다 남는 완료 로그는 버린다.
  const errorLines: string[] = [];
  // 운영 완료 로그의 `sqlStatements`가 이 검사가 센 수와 같은지 맞댄다. 같은 정의라야 운영 숫자로 대표 요청을 고칠 수 있다(ADR 0125 결정 4).
  const loggedStatements = new Map<string, number>();
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: input.database.apiUrl }),
    clock: fixedClock(input.now),
    logWriter: (line) => {
      if (line.includes('"level":"error"')) errorLines.push(line.slice(0, 600));
      if (line.includes('"event":"request_completed"')) {
        const record = JSON.parse(line) as { requestId?: string; sqlStatements?: number };
        if (record.requestId !== undefined && record.sqlStatements !== undefined) loggedStatements.set(record.requestId, record.sqlStatements);
      }
    },
    sessionAuthenticator: signedInSessionAuthenticator,
    testOnlyStatementObserver: (requestId, statement) => {
      if (requestId === undefined) return;
      const list = byRequest.get(requestId) ?? [];
      list.push(statement);
      byRequest.set(requestId, list);
    },
  });
  const server = await runtime.listen(0, "127.0.0.1");
  const displayRecordsBefore = await lastDisplayRecordId(input.database.owner);
  const measurements: OperationMeasurement[] = [];
  const failures: string[] = [];
  try {
    let sequence = 0;
    for (const operation of publicHttpOperationRegistry) {
      if (!isMeasuredRead(operation)) continue;
      const sample = operationSamples[operation.operationId];
      if (sample === undefined) {
        failures.push(`${operation.operationId}: 대표 요청이 없다 — operation-samples.ts에 더한다`);
        continue;
      }
      const shape = sample(input.context);
      let url: string;
      try {
        url = sampleRequestPath(operation, shape);
      } catch (error) {
        failures.push(`${operation.operationId}: 대표 요청이 계약과 맞지 않는다 — ${error instanceof Error ? error.message.slice(0, 300) : String(error)}`);
        continue;
      }
      sequence += 1;
      const requestId = `operation-budget-${sequence}`;
      await forgetGivenValues(input.database.owner, displayRecordsBefore);
      const call = operation.method === "post"
        ? request(server).post(url).send(shape.body as object)
        : request(server).get(url);
      const response = await call.set("x-request-id", requestId).set("origin", "http://localhost:3000");
      const statements = byRequest.get(requestId) ?? [];
      const logged = loggedStatements.get(requestId);
      if (logged !== statements.length) {
        failures.push(`${operation.operationId}: 완료 로그 sqlStatements ${String(logged)}와 관측한 문장 ${statements.length}개가 다르다`);
      }
      if (response.status >= 300) {
        const cause = errorLines.findLast((line) => line.includes(requestId)) ?? "";
        failures.push(`${operation.operationId}: ${response.status} ${JSON.stringify(response.body).slice(0, 200)} ${cause}`);
      }
      if (valueOperations.has(operation.operationId) && await givenNumberCount(input.database.owner) === 0) {
        failures.push(`${operation.operationId}: 대표 요청이 사업장 값의 번호를 하나도 정하지 않았다 — 값을 정하는 SQL이 빠진 채로 쟀다`);
      }
      let rows = 0;
      let heaviest = { rows: -1, head: "" };
      for (const statement of statements) {
        if (!explainable(statement.text)) continue;
        const plan = await input.capture.explain({ text: statement.text, parameters: statement.parameters });
        const read = estimatedRowsRead(plan, input.relationRows);
        rows += read;
        // 로컬에서 숫자의 출처를 볼 때만 쓴다: OPERATION_VERBOSE=<operationId 정규식>
        if (verbose !== undefined && verbose.test(operation.operationId)) {
          console.log(`  [${operation.operationId}] ${read}행 ${statementHead(statement)}`);
          if (process.env.OPERATION_PLAN_DUMP !== undefined) {
            writeFileSync(join(process.env.OPERATION_PLAN_DUMP, `${operation.operationId}-${read}.json`), JSON.stringify(plan, null, 1));
          }
        }
        if (read > heaviest.rows) heaviest = { rows: read, head: statementHead(statement) };
      }
      const budget = effectiveOperationBudget(operation.operationId);
      measurements.push({
        operationId: operation.operationId,
        tier: budget.tier,
        status: response.status,
        statements: statements.length,
        estimatedRowsRead: rows,
        maxStatements: budget.maxStatements,
        maxEstimatedRowsRead: budget.maxEstimatedRowsRead,
        heaviest: heaviest.head,
      });
    }
  } finally {
    await runtime.shutdown();
  }
  const violations: string[] = [];
  const staleExceedances: string[] = [];
  for (const measured of measurements) {
    if (measured.statements > measured.maxStatements) {
      violations.push(`${measured.operationId}(${measured.tier}): SQL ${measured.statements}개 > 상한 ${measured.maxStatements}`);
    }
    if (measured.estimatedRowsRead > measured.maxEstimatedRowsRead) {
      violations.push(`${measured.operationId}(${measured.tier}): 추정 읽는 행 ${measured.estimatedRowsRead} > 상한 ${measured.maxEstimatedRowsRead} — ${measured.heaviest}`);
    }
    const exceeds = operationBudgets[measured.operationId]?.exceeds;
    const spec = operationBudgetTiers[operationBudgets[measured.operationId]?.tier ?? "probe"];
    if (exceeds?.statements !== undefined && measured.statements <= spec.maxStatements) {
      staleExceedances.push(`${measured.operationId}: SQL ${measured.statements}개라 등급 상한 ${spec.maxStatements} 안이다 — exceeds.statements를 지운다`);
    }
    if (exceeds?.estimatedRowsRead !== undefined && measured.estimatedRowsRead <= spec.maxEstimatedRowsRead) {
      staleExceedances.push(`${measured.operationId}: 추정 ${measured.estimatedRowsRead}행이라 등급 상한 ${spec.maxEstimatedRowsRead} 안이다 — exceeds.estimatedRowsRead를 지운다`);
    }
  }
  return { measurements, violations, staleExceedances, failures };
}

export function describeOperationReport(report: OperationCheckReport): string {
  const lines = [`operation ${report.measurements.length}개를 쟀다.`];
  const ordered = [...report.measurements].sort((left, right) => right.estimatedRowsRead - left.estimatedRowsRead);
  for (const measured of ordered) {
    lines.push(`  ${measured.operationId.padEnd(40)} ${measured.tier.padEnd(9)} ${String(measured.status).padStart(3)} SQL ${String(measured.statements).padStart(3)}/${String(measured.maxStatements).padStart(2)}  행 ${String(measured.estimatedRowsRead).padStart(10)}/${measured.maxEstimatedRowsRead}`);
  }
  for (const violation of report.violations) lines.push(`위반 ${violation}`);
  for (const stale of report.staleExceedances) lines.push(`낡은 허용 ${stale}`);
  for (const failure of report.failures) lines.push(`실패 ${failure}`);
  return lines.join("\n");
}
