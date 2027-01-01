/**
 * @module 책임: 값 읽는 시간을 재는 두 스크립트가 함께 쓰는 것 — 합성 DB에서 자리에 든 계정, 그 사업장 등록, 띄운 서버와 요청 재기 — 을 소유한다(#1551, #1571, #1594).
 */
import type { AddressInfo } from "node:net";

import { fixedClock, Temporal } from "@eatbid/domain";

import { createApp } from "../../src/bootstrap/create-app";
import { parseEnvironment } from "../../src/platform/config/environment";
import { seatAccount } from "../account-seats.fixture";
import { createBareAccount } from "../auth-session.fixture";
import type { DisposableDatabase, TestSql } from "../disposable-database.fixture";
import { withBusinessNumberCheckDigit } from "../read-plan/operation-check";
import { signedInSessionAuthenticator, testSubject } from "../session-authenticator.fixture";

const NOW = Temporal.Instant.from("2026-11-30T00:00:00Z");

export interface Account { readonly principal: string; readonly workspace: string }

/** 이용권이 있고 이 지역들의 자리에 든 계정이다. `subject`를 주지 않으면 요청을 보내는 사람의 계정이다. */
export async function createAccount(
  { owner, api }: DisposableDatabase, areaCodeValueIds: readonly string[], subject = testSubject.subject,
): Promise<Account> {
  await createBareAccount(api, subject);
  const [account] = await owner<Account[]>`
    select principal_id::text as principal, workspace_id::text as workspace from app.workspace_membership order by workspace_id desc limit 1`;
  if (account === undefined) throw new Error("작업공간이 없다");
  await owner`insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
    values (${account.workspace}::bigint, '2026-10-01T00:00:00Z', '2027-10-01T00:00:00Z', 'payment', ${account.principal}::bigint, '2026-10-01T00:00:00Z')`;
  await seatAccount(owner, { workspaceId: account.workspace, principalId: account.principal, areaCodeValueIds });
  return account;
}

/** 계정의 사업장을 업체 `from`번부터 `count`곳으로 바꾼다. 배정 기록이 있으면 먼저 지워야 한다. 합성 번호는 검증번호가 맞지 않아 등록할 번호로 고쳐 적는다. */
export async function registerShops(owner: TestSql, account: Account, count: number, from = 1): Promise<void> {
  await owner`delete from app.registered_business where workspace_id = ${account.workspace}::bigint`;
  for (let party = from; party < from + count; party += 1) {
    const number = withBusinessNumberCheckDigit((1_000_000_000 + party * 37).toString());
    await owner`update core.code_value set code = ${number} where code_value_id = ${50_000 + party}`;
    await owner`insert into app.registered_business (workspace_id, business_number, registered_at, registered_by_principal_id)
      values (${account.workspace}::bigint, ${number}, '2026-10-01T00:00:00Z', ${account.principal}::bigint)`;
  }
}

export async function serve<A>(database: DisposableDatabase, work: (request: (path: string) => Promise<Sample>) => Promise<A>): Promise<A> {
  let statements = 0;
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: database.apiUrl }),
    clock: fixedClock(NOW),
    logWriter: (line) => { if (line.includes('"level":"error"')) console.error(line.slice(0, 500)); },
    sessionAuthenticator: signedInSessionAuthenticator,
    // 요청 밖에서 도는 미리 읽기의 문장은 세지 않는다. 요청 번호가 없다.
    testOnlyStatementObserver: (requestId) => { if (requestId !== undefined) statements += 1; },
  });
  const server = await runtime.listen(0, "127.0.0.1");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    return await work(async (path) => {
      statements = 0;
      const started = performance.now();
      const response = await fetch(base + path, { headers: { origin: "http://localhost:3000" } });
      const body = await response.text();
      if (!response.ok) throw new Error(`${path.slice(0, 80)}: ${response.status} ${body.slice(0, 300)}`);
      return { milliseconds: performance.now() - started, statements, body };
    });
  } finally {
    await runtime.shutdown();
  }
}

export interface Sample { readonly milliseconds: number; readonly statements: number; readonly body: string }

export function summary(samples: readonly Sample[]) {
  const sorted = samples.map((sample) => sample.milliseconds).sort((left, right) => left - right);
  const at = (ratio: number) => Math.round(sorted[Math.ceil(sorted.length * ratio) - 1]!);
  return { runs: sorted.length, p50: at(0.5), p95: at(0.95), statements: Math.max(...samples.map((sample) => sample.statements)) };
}
