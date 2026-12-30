// docker PostgreSQL이 필요한 통합 테스트다. 지어낸 업체 셋의 지난 공고(`past-value-split.fixture.ts`) 위에 실제 서버를 스위치를 켜고 끄며 띄운다(#1416).
// 여기서만 확인되는 것은 SQL과 화면 사이의 일치다 — 투찰 시각과 회차를 읽는 두 문장, 배정 기록 읽기, 그리고 홈·결과·장부·공고 상세·개찰 하루가 같은 공고에
// 같은 값과 같은 낙찰 여부를 내는지.
import { describe, expect, test } from "bun:test";
import request from "supertest";
import {
  type auctionLedgerReplaySchema,
  auctionLedgerV1Operations,
  meV1Operations,
  myAuctionLedgerV1Operations,
  myAuctionModelValuesV1Operations,
  myAuctionReplayValuesV1Operations,
  myHomeV2Operations,
  myOpeningDayV1Operations,
  myResultAuctionsV1Operations,
  myResultPeriodsV1Operations,
  myValueMethodWinsV1Operations,
} from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import type { z } from "zod";

import { createBareAccount } from "../../fixtures/auth-session.fixture";
import type { DisposableDatabase, TestSql } from "../../fixtures/disposable-database.fixture";
import {
  addSeptemberRound,
  PAST_SPLIT_BUSINESS_NUMBERS,
  PAST_SPLIT_MODEL_CELL,
  PAST_SPLIT_NOW,
  pastSplitNotices,
  pastValueSplitDatabase,
  publishNextScores,
} from "../../fixtures/past-value-split.fixture";
import { signedInSessionAuthenticator, testSubject } from "../../fixtures/session-authenticator.fixture";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";

type Server = Awaited<ReturnType<Awaited<ReturnType<typeof createApp>>["listen"]>>;
const origin = "http://localhost:3000";

async function serve(database: DisposableDatabase, split: "on" | "off", work: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", CORS_ORIGINS: origin, DATABASE_URL: database.apiUrl, EATBID_VALUE_SPLIT: split }),
    clock: fixedClock(Temporal.Instant.from(PAST_SPLIT_NOW)),
    logWriter: () => undefined,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  try {
    await work(await runtime.listen(0, "127.0.0.1"));
  } finally {
    await runtime.shutdown();
  }
}

/** 화면 읽기 하나다. 답의 자료형을 계약에서 가져와, 없는 칸을 읽으면 타입 검사에서 걸린다. */
interface ReadOperation<Input, Schema extends z.ZodType> {
  readonly buildPath: (input: Input) => string;
  readonly successResponses: { readonly 200: { readonly schema: Schema } };
}

async function read<Input, Schema extends z.ZodType>(server: Server, operation: ReadOperation<Input, Schema>, input: Input): Promise<z.output<Schema>> {
  const path = operation.buildPath(input);
  const response = await request(server).get(path);
  expect([path, response.status]).toEqual([path, 200]);
  return operation.successResponses[200].schema.parse(response.body);
}

async function registerAll(server: Server, database: DisposableDatabase): Promise<readonly string[]> {
  await createBareAccount(database.api, testSubject.subject);
  const ids: string[] = [];
  for (const businessNumber of PAST_SPLIT_BUSINESS_NUMBERS) {
    const response = await request(server).post(meV1Operations.listMyBusinesses.buildPath({ path: undefined })).set("origin", origin).send({ businessNumber });
    expect(response.status).toBe(201);
    ids.push(response.body.business.businessId);
  }
  return ids;
}

/** 배정 기록이다. 둘째 사업장이 먼저 열어 앞 번호를 받았다. */
async function recordAssignments(owner: TestSql, ids: readonly string[]): Promise<void> {
  await owner.unsafe(`
    insert into app.value_split_assignment (workspace_id, registered_business_id, auction_attempt_id, base_amount, assignment_sequence, floor_rate,
      multiple_ten_thousandths, amount, reason, method, method_version, rule_version, assigned_at)
    select workspace_id, registered_business_id, 204, 10000000.00, line.sequence, 90.000, line.cell, line.cell * 900.00, line.reason, 'learned', 'k2-1', 'split-1',
           '2026-09-10T00:00:00Z'
      from app.registered_business
      join (values (${ids[1]}, 1, 9951, 'own'), (${ids[0]}, 2, 9970, 'next')) line (id, sequence, cell, reason) on line.id = registered_business_id`);
}

/**
 * 셋째 사업장은 202에서 지금 모델의 칸(0.9925)을 받은 뒤 해지했다. 다른 계정은 202에서 첫째와 같은 사업자번호로 0.9990을, 203에서 우리에게 없는
 * 사업자번호로 모델의 칸을 받았다.
 */
async function revokeThirdAndRecordElsewhere(owner: TestSql, ids: readonly string[]): Promise<void> {
  await owner.unsafe(`
    with other as (insert into app.workspace (name) values ('다른 계정') returning workspace_id),
    member as (
      insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
      select other.workspace_id, number, (select min(principal_id) from app.principal)
        from other cross join (values ('${PAST_SPLIT_BUSINESS_NUMBERS[0]}'), ('9000000040')) line (number)
      returning workspace_id, registered_business_id, business_number
    ), given as (
      select workspace_id, registered_business_id, 202 as auction, 9925 as cell from app.registered_business where registered_business_id = ${ids[2]}
      union all
      select workspace_id, registered_business_id, case business_number when '9000000040' then 203 else 202 end,
             case business_number when '9000000040' then 9925 else 9990 end
        from member
    )
    insert into app.value_split_assignment (workspace_id, registered_business_id, auction_attempt_id, base_amount, assignment_sequence, floor_rate,
      multiple_ten_thousandths, amount, reason, method, method_version, rule_version, assigned_at)
    select workspace_id, registered_business_id, auction, 10000000.00, 1, 90.000, cell, cell * 900.00, 'own', 'learned', 'k2-1', 'split-1', '2026-09-08T00:00:00Z'
      from given`);
  await owner`update app.registered_business set revoked_at = '2026-09-29T00:00:00Z' where registered_business_id = ${ids[2]!}`;
}

/** `공고:사업장` → `% 낙찰`이다. 화면마다 싣는 모양이 달라 같은 글자로 옮겨 견준다. */
type Shown = ReadonlyMap<string, string>;
const auctionIds = pastSplitNotices.map((notice) => String(notice.auction));
const shownOf = (entries: readonly (readonly [string, string, { value: { rate: { value: string } }; won: boolean } | null])[]): Shown =>
  new Map(entries.flatMap(([auction, business, value]) => value === null ? [] : [[`${auction}:${business}`, `${value.value.rate.value} ${value.won}`] as const])
    .sort(([left], [right]) => left.localeCompare(right)));
const valueOrNull = (replay: z.output<typeof auctionLedgerReplaySchema> | undefined) => replay?.state === "value" ? replay : null;

/** 지난 eatbid 값을 싣는 화면마다의 읽기다. 새 자리가 생기면 여기에 더한다. */
const readers: Readonly<Record<string, (server: Server, ids: readonly string[]) => Promise<Shown>>> = {
  "사업장별 장부": async (server, ids) => shownOf((await Promise.all(ids.map(async (businessId) => {
    const body = await read(server, auctionLedgerV1Operations.getBusinessAuctionLedger, {
      path: { businessId }, query: { fromMonth: "2026-09", throughMonth: "2026-09", include: ["replay"] },
    });
    return body.rows.map((row) => [row.auctionId, businessId, valueOrNull(row.replay)] as const);
  }))).flat()),
  "계정 장부": async (server) => shownOf((await read(server, myAuctionLedgerV1Operations.getMyAuctionLedger, {
    path: undefined, query: { month: "2026-09", include: ["replay"] },
  })).rows.map((row) => [row.auctionId, row.businessId, valueOrNull(row.replay)] as const)),
  "결과 목록": async (server) => shownOf((await read(server, myResultAuctionsV1Operations.listMyResultAuctions, {
    path: undefined, query: { fromMonth: "2026-09", throughMonth: "2026-09" },
  })).rows.flatMap((row) => row.mine.map((mine) => [row.auctionId, mine.businessId, mine.methods.selected] as const))),
  "공고 상세의 명단": async (server, ids) => shownOf((await Promise.all(ids.map(async (businessId) => {
    const body = await read(server, myAuctionReplayValuesV1Operations.getMyAuctionReplayValues, { path: undefined, query: { businessId, auctionId: auctionIds } });
    return body.values.map((entry) => [entry.auctionId, businessId, valueOrNull(entry.replay)] as const);
  }))).flat()),
  "공고 상세의 값 고르기": async (server, ids) => shownOf((await read(server, myAuctionModelValuesV1Operations.getMyAuctionModelValues, {
    path: undefined, query: { businessId: [...ids], auctionId: auctionIds },
  })).businesses.flatMap((business) => business.rows.map((row) => [row.auctionId, business.businessId, valueOrNull(row.replay)] as const))),
  "개찰 하루": async (server) => shownOf((await Promise.all(pastSplitNotices.map(async (notice) => (await read(server,
    myOpeningDayV1Operations.getMyOpeningDay, { path: { day: notice.openedAt.slice(0, 10) } })).rows
    .map((row) => [row.auctionId, row.businessId, valueOrNull(row.replay)] as const)))).flat()),
};

/** 모든 화면이 같은 값을 냈는지 보고 그 값을 돌려준다. */
async function agreedValues(server: Server, ids: readonly string[]): Promise<Shown> {
  const [first, ...rest] = await Promise.all(Object.entries(readers).map(async ([name, of]) => [name, await of(server, ids)] as const));
  for (const [name, shown] of rest) expect([name, Object.fromEntries(shown)]).toEqual([name, Object.fromEntries(first![1])]);
  return first![1];
}

const wonAuctions = (shown: Shown): readonly string[] =>
  [...shown].filter(([, value]) => value.endsWith("true")).map(([key]) => key.split(":")[0]!);

/** 홈·결과 기간·값 방식 집계가 센 9월 숫자다. 셋이 같은 수를 내는지 함께 본다. */
async function septemberOf(server: Server) {
  const home = await read(server, myHomeV2Operations.getMyHome, { path: undefined });
  const periods = await read(server, myResultPeriodsV1Operations.getMyResultPeriods, { path: undefined });
  const wins = await read(server, myValueMethodWinsV1Operations.getMyValueMethodWins, {
    path: undefined, query: { fromMonth: "2026-09", throughMonth: "2026-09", include: ["selected-source"] },
  });
  const methodOf = (method: "selected" | "k2") => wins.methods.find((row) => row.method === method)!.figures;
  const selected = methodOf("selected");
  const september = <Row extends { readonly month: string }>(months: readonly Row[]) => months.find((row) => row.month === "2026-09");
  const { replayWins } = home;
  expect(replayWins.kind === "counted" && september(replayWins.months)?.figures).toEqual(selected);
  expect(september(periods.months)?.figures.replay).toMatchObject({ kind: "counted", compared: selected.compared, won: selected.replayWon });
  return {
    selected, k2: methodOf("k2"), selectedSource: wins.selectedSource,
    versions: [home.basis.calculationVersion, periods.meta.calculationVersion, wins.basis.calculationVersion],
  };
}

describe("지난 값 나누기 HTTP(PostgreSQL)", () => {
  test("스위치를 켜면 모든 화면이 나눈 값을 똑같이 내고, 꺼져 있으면 재생 성적의 값을 그대로 낸다", async () => {
    await pastValueSplitDatabase.withDatabase(async (database) => {
      let ids: readonly string[] = [];
      await serve(database, "off", async (server) => {
        ids = await registerAll(server, database);
        await recordAssignments(database.owner, ids);
        const shown = await agreedValues(server, ids);
        // 0.9937 × 90% = 89.4330%다. 배정 기록이 있어도 읽지 않는다.
        expect([...shown.values()]).toEqual(Array.from({ length: 12 }, () => `${((PAST_SPLIT_MODEL_CELL * 90) / 10_000).toFixed(4)} true`));
        const september = await septemberOf(server);
        expect(september.selectedSource).toEqual({ method: "k2", months: [{ month: "2026-09", method: "k2" }] });
        expect(september.selected).toEqual(september.k2);
        expect(september.versions.some((version) => version.includes("split"))).toBe(false);
      });

      let split: Shown = new Map();
      await serve(database, "on", async (server) => {
        split = await agreedValues(server, ids);
        // 넣은 자리 열두 곳 모두에 값이 있다. 값이 빠지면 아래의 "서로 다르다"가 거저 맞는다.
        expect(split.size).toBe(12);
        const rateOf = (auction: number, business: number) => split.get(`${auction}:${ids[business]}`)?.split(" ")[0];
        for (const auction of [201, 202, 205]) expect(new Set([0, 1, 2].map((business) => rateOf(auction, business))).size).toBe(3);
        // 먼저 넣은 업체가 자기 모델 값을 받는다. 201은 셋째, 205도 셋째 사업장이 먼저 넣었다.
        for (const auction of [201, 205]) expect(rateOf(auction, 2)).toBe("89.4330");
        // 한 곳만 넣은 공고는 그대로이고, 기록이 있는 공고는 기록한 칸(0.9970·0.9951)이다.
        expect([rateOf(203, 0), rateOf(203, 1)]).toEqual([undefined, "89.4330"]);
        expect([rateOf(204, 0), rateOf(204, 1)]).toEqual(["89.7300", "89.5590"]);
        // 공고마다 낙찰은 한 곳이다.
        expect([...wonAuctions(split)].sort()).toEqual(["201", "202", "203", "204", "205"]);

        const september = await septemberOf(server);
        expect(september.selected).toMatchObject({ compared: 5, replayWon: 5, won: 0 });
        expect(september.selectedSource).toEqual({ method: null, months: [{ month: "2026-09", method: null }] });
        expect(september.versions.every((version) => version.endsWith("+past-split-1"))).toBe(true);
        // 사업장 하나만 골라도 값은 계정 전부로 나눈 값이다.
        const only = await read(server, myResultAuctionsV1Operations.listMyResultAuctions, {
          path: undefined, query: { businessId: [ids[0]!], fromMonth: "2026-09", throughMonth: "2026-09" },
        });
        const alone = shownOf(only.rows.flatMap((row) => row.mine.map((mine) => [row.auctionId, mine.businessId, mine.methods.selected] as const)));
        expect(Object.fromEntries(alone)).toEqual(Object.fromEntries([...split].filter(([key]) => key.endsWith(`:${ids[0]}`))));
      });

      // 투찰한 뒤에 개찰한 회차가 늘어도 값이 그대로다. 보관한 답이 없는 새 서버로 다시 계산한다.
      await addSeptemberRound(database.owner, 301);
      await serve(database, "on", async (server) => {
        expect(Object.fromEntries(await agreedValues(server, ids))).toEqual(Object.fromEntries(split));
      });

      // 모델을 다시 계산해 칸이 모두 바뀌어도 기록한 공고는 받은 값 그대로다.
      await publishNextScores(database.owner, 9925);
      await serve(database, "on", async (server) => {
        const next = await agreedValues(server, ids);
        for (const business of [0, 1]) expect(next.get(`204:${ids[business]}`)).toBe(split.get(`204:${ids[business]}`)!);
        expect(next.get(`203:${ids[1]}`)?.split(" ")[0]).toBe("89.3250");
      });

      // 해지한 사업장이 받은 칸은 남은 사업장에 다시 주지 않는다. 다른 계정의 기록은 같은 사업자번호일 때만 이어받는다.
      await revokeThirdAndRecordElsewhere(database.owner, ids);
      await serve(database, "on", async (server) => {
        const left = ids.slice(0, 2);
        const next = await agreedValues(server, left);
        const rateOf = (auction: number, business: number) => next.get(`${auction}:${ids[business]}`)?.split(" ")[0];
        expect(rateOf(202, 0)).toBe("89.9100");
        expect(rateOf(202, 1)).toMatch(/^\d+\.\d{4}$/);
        expect(["89.3250", "89.9100"]).not.toContain(rateOf(202, 1)!);
        expect(rateOf(203, 1)).toBe("89.3250");
      });
    });
    await pastValueSplitDatabase.expectOwnedContainersCleanedUp();
  }, 300_000);
});
