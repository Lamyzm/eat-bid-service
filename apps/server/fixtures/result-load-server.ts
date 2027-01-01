/**
 * @module 책임: 결과 화면 use case 셋이 DB 대신 지어낸 자료 100,000줄을 읽는 서버를 Node 프로세스 하나로 띄우고, 부모가 물을 때 그동안 남긴 오류 로그를
 * 돌려준다(#1451).
 *
 * 시험은 bun에서 돌지만 운영 서버는 Node다. 이벤트 루프의 차례와 연결이 끊긴 때 오는 신호가 둘 사이에 달라서 여기만 Node로 띄운다. guard·입력·응답
 * 검사는 운영과 같은 길을 지난다. 멈춘 시간은 `load/event-loop-probe.mjs`가 같은 IPC로 답한다.
 */
import type { AddressInfo } from "node:net";
import { fixedClock } from "@eatbid/domain";
import { Effect } from "effect";

import { createApp } from "../src/bootstrap/create-app";
import type { AccountRepository } from "../src/modules/account/application/account-repository";
import { GetMyResultPeriods } from "../src/modules/procurement/application/get-my-result-periods";
import { GetMyValueMethodWins } from "../src/modules/procurement/application/get-my-value-method-wins";
import { ListMyResultAuctions } from "../src/modules/procurement/result-auctions/application/list-my-result-auctions";
import { parseEnvironment } from "../src/platform/config/environment";
import { signedInSessionAuthenticator } from "./session-authenticator.fixture";
import { SYNTHETIC_NOW, SYNTHETIC_WORKSPACE, syntheticResults } from "./synthetic-results.fixture";

const results = syntheticResults(40_000);
if (results.rows < 100_000) throw new Error(`자료가 100,000줄보다 적다: ${results.rows}`);

const errors: string[] = [];
const application = await createApp({
  environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
  logWriter: (line) => { if (line.includes('"level":"error"')) errors.push(line); },
  databaseReadiness: { isReady: () => true },
  clock: fixedClock(SYNTHETIC_NOW),
  sessionAuthenticator: signedInSessionAuthenticator,
  accountRepository: {
    findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: SYNTHETIC_WORKSPACE, name: "내 워크스페이스", role: "owner" as const } }),
  } as unknown as AccountRepository,
});

for (const [token, synthetic] of [
  [GetMyResultPeriods, results.periods], [GetMyValueMethodWins, results.methodWins], [ListMyResultAuctions, results.auctions],
] as const) {
  const wired = application.app.get<{ execute: (input: never) => Effect.Effect<unknown, unknown> }>(token, { strict: false });
  wired.execute = (input) => synthetic.execute(input);
}

const server = await application.listen(0, "127.0.0.1");
process.on("message", (message) => {
  if (message === "errors") process.send!({ errors });
});
process.on("disconnect", () => { process.exit(0); });
process.send!({ port: (server.address() as AddressInfo).port });
