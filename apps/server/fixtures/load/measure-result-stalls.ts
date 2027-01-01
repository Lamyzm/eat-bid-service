/**
 * @module 책임: 결과 화면의 긴 기간 계산이 서버를 얼마나 멈추게 하는지 지어낸 자료 약 100,000줄에서 잰다. 서버 build를 여럿 주면 같은 DB에 차례로
 * 붙여 전후를 견주고, 응답 본문이 글자까지 같은지도 확인한다(#1451).
 *
 * 사업장 10곳인 계정 하나가 2017년 12월부터 넣은 공고를 모두 고른다. 서버는 운영처럼 Node에서 `dist/main.js`로 따로 띄우고, 무거운 요청이 도는 동안
 * 가벼운 `session`을 계속 보내 답이 오기까지의 시간을 잰다. 같은 자료의 SQL 시간은 `explain analyze`로 따로 낸다. 업체·공고·사람은 모두 합성
 * 자료다. 컨테이너를 띄우므로 `pnpm heavy`로 부른다.
 *
 * 쓰는 법: `bun fixtures/load/measure-result-stalls.ts <결과 JSON 경로> [이름=dist 폴더 ...]` (apps/server에서, 기본은 `지금=dist`).
 */
import { createHmac, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import {
  myHomeV2Operations, myResultAuctionsV1Operations, myResultPeriodsV1Operations, myValueMethodWinsV1Operations, myWinnerRankingV1Operations, sessionV1Operations,
} from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { resultFactsQuery } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-result-period-reader";
import { rowsOf } from "../../src/modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { createManagedDatabase } from "../../src/platform/database/managed-database";
import { roundSummaryOf } from "../../src/platform/database/round-summary/round-summary-relation";
import { createUnitOfWork } from "../../src/platform/database/unit-of-work";
import { createBareAccount } from "../auth-session.fixture";
import { disposableDatabase, type DisposableDatabase, type TestSql } from "../disposable-database.fixture";
import { registerShops, type Account } from "./measured-account";
import { advanceAppIdentities, seedSyntheticVolume } from "./synthetic-seed";

const [resultPath, ...buildArguments] = process.argv.slice(2);
if (resultPath === undefined) throw new Error("쓰는 법: bun fixtures/load/measure-result-stalls.ts <결과 JSON 경로> [이름=dist 폴더 ...]");
const builds = (buildArguments.length === 0 ? ["지금=dist"] : buildArguments).map((argument) => {
  const [name, folder] = argument.split("=");
  if (name === undefined || folder === undefined) throw new Error(`build는 이름=폴더로 적는다: ${argument}`);
  return { name, folder: resolve(folder) };
});

const SHOPS = 10;
const RUNS = 3;
/** 부를 때마다 새로 만든다. 시험 값이어도 글자로 적으면 비밀 검사가 유출로 본다. */
const SECRET = `${randomUUID()}${randomUUID()}`;
const USER = "measure-result-stalls";
const TOKEN = randomUUID();
const PORT = 4491;
const FIRST_MONTH = "2017-12";
/** 무거운 요청을 보내고 끊기까지다(밀리초). */
const CANCEL_AFTER = 1_500;

/** 업체 1~10이 최신 개정본의 열에 여섯에 넣는다. 투찰률은 하한 아래·위에 고르게 퍼지고, 최근 12달의 하한 90% 공고에는 방식 셋의 재생 값이 있다. */
const resultSeed = `
  set session_replication_role = replica;
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, amount, currency, bid_rate, source_status_code_value_id, observation_id)
  select revision.auction_revision_id, revision.auction_attempt_id, revision.opened_at, 100 + party, party, party, 1000000 + party * 1000, 'KRW',
         88.500 + (revision.auction_attempt_id * 7 + party * 131) % 3000 / 1000.0, 1326, revision.auction_revision_id
    from mart.org_round_summary summary
    join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
   cross join generate_series(1, ${SHOPS}) party
   where revision.opened_at >= '2017-12-01T00:00:00+09:00' and (revision.auction_attempt_id * 31 + party * 17) % 10 < 6;
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at, computed_at, activated_at, row_count) overriding system value
  values (9911, 'value_model_score', md5('result-stalls')::uuid, 'vcr5', repeat('c', 40), 'active', '2026-11-29', '2026-11-29', '2026-11-29', '2026-11-29', 1);
  insert into mart.value_model_score
    (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome, auction_count, expected_wins, replay_wins, expected_amount, replay_amount,
     actual_expected_wins, actual_replay_wins, actual_expected_amount, actual_replay_amount, wins_difference_low, wins_difference_high, amount_difference_low,
     amount_difference_high, computed_in_build_id, source_release_id, calc_version, computed_at)
  select 9911, party, month::date, model, model || '-v1', 'replay', 'computed', 90, 5, 5, 31000000, 30000000, 2, 2, 20000000, 19000000, -0.5, 2.75, -1500000, 23500000,
         9911, md5('result-stalls')::uuid, 'vcr5', '2026-11-29'
    from generate_series(1, ${SHOPS}) party cross join generate_series(timestamp '2025-11-01', timestamp '2026-11-01', interval '1 month') month
   cross join unnest(array['k2', 'v6', 'b0']) model;
  insert into mart.value_model_score_round
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id, multiple_ten_thousandths, replay_awarded, in_sample,
     ticket_multiples, computed_in_build_id, source_release_id, calc_version, computed_at)
  select 9911, bid.supplier_party_id, bid.auction_attempt_id, bid.auction_revision_id, date_trunc('month', bid.opened_at at time zone 'Asia/Seoul')::date, model.id,
         own.cell + model.shift, (bid.auction_attempt_id + model.shift) % 11 = 0, false,
         case when model.id = 'k2' then array(select (own.cell + step * 13)::smallint from generate_series(0, 19) step order by step) end,
         9911, md5('result-stalls')::uuid, 'vcr5', '2026-11-29'
    from core.bid_submission bid
    join mart.org_round_summary summary on summary.auction_revision_id = bid.auction_revision_id and summary.floor_rate = 90
   cross join lateral (select 9900 + (bid.supplier_party_id * 7 + bid.auction_attempt_id * 3) % 20 as cell) own
   cross join (values ('k2', 0), ('b0', 4), ('v6', 8)) model (id, shift)
   where bid.supplier_party_id <= ${SHOPS} and bid.roster_ordinal = 100 + bid.supplier_party_id and bid.opened_at >= '2025-12-01' and bid.opened_at < '2026-11-28';
  set session_replication_role = origin;
  analyze core.bid_submission;
  analyze mart.value_model_score_round;
`;

const none = { path: undefined } as const;
const span = { fromMonth: FIRST_MONTH } as const;
const requests = {
  "기간 집계": myResultPeriodsV1Operations.getMyResultPeriods.buildPath({ ...none, query: { include: ["won-amount", "near-miss", "points", "point-methods"] } }),
  "값 방식 집계": myValueMethodWinsV1Operations.getMyValueMethodWins.buildPath({
    ...none, query: { ...span, missedMethod: "selected", include: ["businesses", "years", "title", "selected-source"] },
  }),
  "공고 목록": myResultAuctionsV1Operations.listMyResultAuctions.buildPath({ ...none, query: { q: "합성", compare: "differs", method: "k2", include: ["counts", "title"] } }),
  "낙찰 업체 순위": myWinnerRankingV1Operations.getMyWinnerRanking.buildPath({ ...none, query: { ...span, include: ["cumulative"] } }),
  홈: myHomeV2Operations.getMyHome.buildPath({ ...none, query: { include: ["region", "collected", "closing-today"] } }),
} as const;
const sessionPath = sessionV1Operations.getCurrentSession.buildPath({ ...none, query: undefined } as never);

const signature = createHmac("sha256", SECRET).update(TOKEN).digest("base64");
const headers = { origin: "https://measure.invalid", cookie: `__Secure-better-auth.session_token=${encodeURIComponent(`${TOKEN}.${signature}`)}` };

async function signIn({ owner, api }: DisposableDatabase): Promise<Account> {
  await owner`insert into app.auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt")
              values (${USER}, '측정 사용자', 'measure@example.com', true, now(), now())`;
  await owner`insert into app.auth_session (id, "expiresAt", token, "createdAt", "updatedAt", "userId")
              values (${USER}, now() + interval '7 days', ${TOKEN}, now(), now(), ${USER})`;
  const resolved = await createBareAccount(api, USER);
  const account = { principal: resolved.principalId.toString(), workspace: resolved.workspace.workspaceId.toString() };
  await owner`insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
    values (${account.workspace}::bigint, '2026-10-01T00:00:00Z', '2099-10-01T00:00:00Z', 'payment', ${account.principal}::bigint, '2026-10-01T00:00:00Z')`;
  return account;
}

interface Probe { readonly longestStall: number; readonly busy: number }
interface Server {
  readonly ask: (kind: "reset" | "read") => Promise<Probe>;
  readonly stop: () => Promise<void>;
}

async function startServer(folder: string, databaseUrl: string): Promise<Server> {
  const waiting: ((probe: Probe) => void)[] = [];
  const child = Bun.spawn(["node", "--import", new URL("./event-loop-probe.mjs", import.meta.url).href, "--enable-source-maps", resolve(folder, "main.js")], {
    env: {
      ...process.env, NODE_ENV: "production", PORT: String(PORT), DATABASE_URL: databaseUrl, BUILD_SHA: "0".repeat(40), EATBID_VALUE_SPLIT: "on",
      CORS_ORIGINS: "https://measure.invalid", BETTER_AUTH_URL: "https://measure.invalid", BETTER_AUTH_SECRET: SECRET, GOOGLE_CLIENT_ID: "measure", GOOGLE_CLIENT_SECRET: "measure",
    },
    stdout: "pipe", stderr: "inherit", serialization: "json",
    ipc: (message) => { waiting.shift()?.(message as Probe); },
  });
  // 서버가 알리는 결함만 옮긴다. 완료 로그는 요청마다 한 줄이라 모두 옮기면 결과가 묻힌다.
  void (async () => {
    const decoder = new TextDecoder();
    for await (const chunk of child.stdout) for (const line of decoder.decode(chunk, { stream: true }).split("\n")) if (line.includes('"level":"error"')) console.error(line.slice(0, 400));
  })();
  const deadline = performance.now() + 60_000;
  while (!(await fetch(`http://127.0.0.1:${PORT}/health/live`).then((response) => response.ok, () => false))) {
    if (performance.now() > deadline) throw new Error("서버가 60초 안에 뜨지 않았다");
    await Bun.sleep(100);
  }
  return {
    ask: (kind) => new Promise((answer) => { waiting.push(answer); child.send({ probe: kind }); }),
    stop: async () => { child.kill(); await child.exited; },
  };
}

async function read(path: string, signal?: AbortSignal): Promise<{ readonly milliseconds: number; readonly body: string }> {
  const started = performance.now();
  const response = await fetch(`http://127.0.0.1:${PORT}${path}`, { headers, signal });
  const body = await response.text();
  if (!response.ok) throw new Error(`${path.slice(0, 80)}: ${response.status} ${body.slice(0, 300)}`);
  return { milliseconds: performance.now() - started, body };
}

/** `work`가 도는 동안 앞 답을 기다리지 않고 0.05초마다 `session`을 보낸다. */
async function besideSession<A>(server: Server, work: () => Promise<A>) {
  await server.ask("reset");
  const sessions: Promise<number>[] = [];
  let done = false;
  const probing = (async () => {
    while (!done) {
      sessions.push(read(sessionPath).then((answer) => answer.milliseconds));
      await Bun.sleep(50);
    }
  })();
  const started = performance.now();
  const answer = await work().finally(() => { done = true; });
  const milliseconds = performance.now() - started;
  await probing;
  const waits = (await Promise.all(sessions)).sort((left, right) => left - right);
  const { longestStall, busy } = await server.ask("read");
  return {
    answer,
    row: { 걸린시간: Math.round(milliseconds), 최장멈춤: Math.round(longestStall), session최대: Math.round(waits.at(-1)!), session중앙: Math.round(waits[Math.floor(waits.length / 2)]!), 일한시간: Math.round(busy) },
  };
}

const sleepUntilIdle = async (server: Server) => {
  for (;;) {
    await server.ask("reset");
    await Bun.sleep(200);
    if ((await server.ask("read")).busy < 40) return;
  }
};

type Explained = readonly [{ readonly "Execution Time": number; readonly Plan: { readonly "Actual Rows": number } }];

async function sqlTimes(database: DisposableDatabase, parties: readonly bigint[]) {
  // 서버와 같은 연결로 잰다. 시험용 연결은 JIT가 켜져 있고 문장 제한 시간도 다르다.
  const managed = createManagedDatabase(database.apiUrl);
  return await createUnitOfWork({ transaction: (work) => managed.readSnapshot(work) }).run(async (handle) => {
    const rounds = await roundSummaryOf(handle);
    if (rounds === null) throw new Error("활성 회차 요약이 없다");
    const query = resultFactsQuery(rounds, {
      openedFrom: Temporal.Instant.from("2017-11-30T15:00:00Z"), openedBefore: Temporal.Instant.from("2026-12-31T15:00:00Z"), supplierPartyIds: parties,
    });
    const milliseconds: number[] = [];
    let rows = 0;
    for (let run = 0; run < RUNS; run += 1) {
      const [line] = await rowsOf<{ "QUERY PLAN": string | Explained }>(handle, sql`explain (analyze, timing off, format json) ${query}`);
      const plan = line!["QUERY PLAN"];
      const [root] = typeof plan === "string" ? JSON.parse(plan) as Explained : plan;
      milliseconds.push(Math.round(root["Execution Time"]));
      rows = root.Plan["Actual Rows"];
    }
    return { rows, milliseconds };
  }).finally(() => managed.onApplicationShutdown());
}

/** 응답마다 부른 시각(`asOf`)이 들어 있어, 견줄 때는 그 칸만 비운다. */
const comparable = (body: string) => body.replace(/"asOf":"[^"]+"/g, '"asOf":""');

/** 앞에 받은 같은 응답과 글자까지 견준다. 다르면 처음 달라지는 자리를 보여 준다. */
function expectSameBody(name: string, title: string, body: string): void {
  const now = comparable(body);
  const before = bodies.get(title);
  if (before === undefined) bodies.set(title, now);
  if (before === undefined || before === now) return;
  const at = [...now].findIndex((letter, index) => letter !== before[index]);
  throw new Error(`${name}: ${title}의 응답이 앞과 다르다 — ${before.slice(at - 60, at + 60)} / ${now.slice(at - 60, at + 60)}`);
}

const report: Record<string, unknown> = {};
const bodies = new Map<string, string>();
await disposableDatabase({
  task: "1451-measure",
  migrationApplyCount: 1,
  seed: async (owner: TestSql) => {
    await seedSyntheticVolume(owner as never);
    await owner.unsafe(resultSeed);
    await advanceAppIdentities(owner as never);
  },
}).withDatabase(async (database) => {
  const account = await signIn(database);
  await registerShops(database.owner, account, SHOPS);
  const parties = Array.from({ length: SHOPS }, (_, index) => BigInt(index + 1));
  report.sql = await sqlTimes(database, parties);
  console.log("SQL", JSON.stringify(report.sql));
  const recent = await database.owner<{ id: string }[]>`
    select distinct auction_attempt_id::text as id from core.bid_submission where supplier_party_id = 1 and roster_ordinal = 101 order by id limit 3`;
  const paths = {
    ...requests,
    "공고 셋 다시 읽기": myResultAuctionsV1Operations.listMyResultAuctions.buildPath({ ...none, query: { ids: recent.map((row) => row.id), include: ["title"] } }),
  };
  for (const { name, folder } of builds) {
    const server = await startServer(folder, database.apiUrl);
    const rows: Record<string, unknown> = {};
    try {
      for (const path of Object.values(paths)) await read(path);
      await sleepUntilIdle(server);
      for (const [title, path] of Object.entries(paths)) {
        const runs = [];
        for (let run = 0; run < RUNS; run += 1) {
          const { answer, row } = await besideSession(server, () => read(path));
          runs.push(row);
          expectSameBody(name, title, answer.body);
        }
        rows[title] = runs;
        console.log(name, title, JSON.stringify(runs), `${Math.round(bodies.get(title)!.length / 1024)}KB`);
      }
      const together = [];
      for (let run = 0; run < RUNS; run += 1) together.push((await besideSession(server, () => Promise.all(Object.values(requests).map((path) => read(path))))).row);
      rows["다섯 요청 함께"] = together;
      console.log(name, "다섯 요청 함께", JSON.stringify(together));
      await sleepUntilIdle(server);
      const cancelled = [];
      for (let run = 0; run < RUNS; run += 1) {
        // SQL이 끝나고 계산이 시작된 뒤에 끊어야 계산이 멈추는지 보인다. 끊은 뒤 서버가 더 일한 시간을 낸다.
        const started = performance.now();
        const control = new AbortController();
        const request = read(requests["값 방식 집계"], control.signal).catch(() => undefined);
        await Bun.sleep(CANCEL_AFTER);
        await server.ask("reset");
        control.abort();
        await request;
        await Bun.sleep(5_000);
        cancelled.push({ 끊은때: Math.round(performance.now() - started - 5_000), 끊은뒤일한시간: Math.round((await server.ask("read")).busy) });
      }
      rows["끊은 요청"] = cancelled;
      console.log(name, "끊은 요청", JSON.stringify(cancelled));
    } finally {
      await server.stop();
    }
    report[name] = rows;
  }
});
writeFileSync(resultPath, `${JSON.stringify(report, null, 2)}\n`);
