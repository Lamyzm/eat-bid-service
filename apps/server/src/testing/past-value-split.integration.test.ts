// docker PostgreSQL이 필요한 통합 테스트다. 지어낸 업체 셋의 지난 공고(`past-value-split.fixture.ts`) 위에 실제 서버를 띄운다(#1416, #1571).
// 여기서만 확인되는 것은 SQL과 화면 사이의 일치다 — 저장한 번호, K2 값 목록, 차례를 정할 투찰을 읽는 문장과, 홈·결과·장부·공고 상세·개찰 하루가 같은 공고에
// 같은 값과 같은 낙찰 여부를 내는지. 읽기 계획 검사의 합성 DB에는 재생 성적과 번호가 없어, 서버가 지난 값을 정하며 보내는 SQL 수도 여기서 성능 기준과
// 맞댄다(#1586).
import { describe, expect, test } from "bun:test";
import request from "supertest";
import {
  type auctionLedgerReplaySchema,
  auctionLedgerV1Operations,
  effectiveOperationBudget,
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
  fillMissingLists,
  moveRoster,
  PAST_SPLIT_BUSINESS_NUMBERS,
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

/** 요청마다 보낸 SQL 수다. 요청 번호가 없는 문장은 서버가 켜진 뒤 스스로 도는 준비 작업의 것이라 세지 않는다. */
const statementsByRequest = new Map<string, number>();
/** 이 시험의 로그인은 SQL을 보내지 않는다. 실제 서버는 쿠키에 실은 세션 사본의 유효 시간이 지나면 세션과 사용자를 한 문장씩 읽는다. */
const SESSION_STATEMENTS = 2;

async function serve(database: DisposableDatabase, work: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", CORS_ORIGINS: origin, DATABASE_URL: database.apiUrl }),
    clock: fixedClock(Temporal.Instant.from(PAST_SPLIT_NOW)),
    logWriter: () => undefined,
    sessionAuthenticator: signedInSessionAuthenticator,
    testOnlyStatementObserver: (requestId) => {
      if (requestId !== undefined) statementsByRequest.set(requestId, (statementsByRequest.get(requestId) ?? 0) + 1);
    },
  });
  try {
    await work(await runtime.listen(0, "127.0.0.1"));
  } finally {
    await runtime.shutdown();
  }
}

/** 화면 읽기 하나다. 답의 자료형을 계약에서 가져와, 없는 칸을 읽으면 타입 검사에서 걸린다. */
interface ReadOperation<Input, Schema extends z.ZodType> {
  readonly operationId: string;
  readonly buildPath: (input: Input) => string;
  readonly successResponses: { readonly 200: { readonly schema: Schema } };
}

async function read<Input, Schema extends z.ZodType>(server: Server, operation: ReadOperation<Input, Schema>, input: Input): Promise<z.output<Schema>> {
  const path = operation.buildPath(input);
  const response = await request(server).get(path);
  expect([path, response.status]).toEqual([path, 200]);
  // 값을 정하지 못한 공고는 보관하지 않고 요청마다 다시 읽는다. 그런 공고가 있는 동안의 수가 새로 개찰한 공고를 처음 읽을 때의 수다.
  const statements = statementsByRequest.get(response.header["x-request-id"]!)! + SESSION_STATEMENTS;
  expect([path, statements <= effectiveOperationBudget(operation.operationId).maxStatements, statements]).toEqual([path, true, statements]);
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

type TicketLine = { readonly workspaceId: string; readonly businessId: string; readonly businessNumber: string | null; readonly auction: number; readonly sequence: number; readonly cell: number; readonly method?: string };

/** 개찰 전에 저장한 번호다. 사업자번호가 비어 있으면 번호표 앞의 규칙이 남긴 기록이다. */
async function recordTickets(owner: TestSql, lines: readonly TicketLine[], assignedAt: string): Promise<void> {
  await owner`insert into app.value_split_assignment ${owner(lines.map((line) => ({
    workspace_id: line.workspaceId, registered_business_id: line.businessId, business_number: line.businessNumber, auction_attempt_id: line.auction,
    base_amount: "10000000.00", assignment_sequence: line.sequence, floor_rate: "90.000", multiple_ten_thousandths: line.cell,
    amount: (line.cell * 900).toFixed(2), reason: line.sequence === 1 ? "own" : "next", method: line.method ?? "learned", method_version: "k2-1",
    rule_version: line.businessNumber === null ? "split-1" : "split-3", assigned_at: assignedAt,
  })))}`;
}

type SeenLine = { readonly auction: number; readonly supplierPartyId: number | null; readonly method: string; readonly methodVersion: string; readonly rate: string };

/** 계정의 화면이 마감 전에 보인 줄이다. */
async function recordSeen(owner: TestSql, workspaceId: string, lines: readonly SeenLine[]): Promise<void> {
  const shownAt = "2026-09-08T00:00:00Z";
  await owner`insert into app.bid_display_record ${owner(lines.map((line) => ({
    workspace_id: workspaceId, auction_attempt_id: line.auction, supplier_party_id: line.supplierPartyId, method: line.method, method_version: line.methodVersion,
    floor_rate: "90.000", first_base_relative_rate: line.rate, first_served_at: shownAt, last_served_at: shownAt,
  })))}`;
}

const workspaceOf = async (owner: TestSql, businessId: string): Promise<string> =>
  (await owner<{ id: string }[]>`select workspace_id::text as id from app.registered_business where registered_business_id = ${businessId}`)[0]!.id;

/**
 * 204에서 둘째 사업장이 첫 번호를 받았고, 이 계정은 둘째의 번호만 봤다. K2가 없는 208과 206에서는 셋째와 둘째가 전국 규칙의 번호를 받았는데, 화면에서 본 것은
 * 208뿐이다. 201과 206의 번호는 다른 고객이 공고를 열어 정해진 것이라 값으로 나오면 안 된다(ADR 0156 결정 9). 205의 기록은 앞 규칙의 것이라 읽지 않아야 한다.
 */
async function recordOwnTickets(owner: TestSql, ids: readonly string[]): Promise<void> {
  const workspaceId = await workspaceOf(owner, ids[0]!);
  const line = (business: number, rest: Pick<TicketLine, "auction" | "sequence" | "cell" | "method">) =>
    ({ workspaceId, businessId: ids[business]!, businessNumber: PAST_SPLIT_BUSINESS_NUMBERS[business]!, ...rest });
  await recordTickets(owner, [
    line(1, { auction: 204, sequence: 1, cell: 9951 }),
    line(0, { auction: 204, sequence: 2, cell: 9970 }),
    line(0, { auction: 201, sequence: 1, cell: 9990 }),
    line(1, { auction: 201, sequence: 2, cell: 9950 }),
    line(2, { auction: 208, sequence: 1, cell: 10050, method: "national-rule" }),
    line(1, { auction: 206, sequence: 1, cell: 10050, method: "national-rule" }),
    { ...line(0, { auction: 205, sequence: 1, cell: 9960 }), businessNumber: null },
  ], "2026-09-08T00:00:00Z");
  await recordSeen(owner, workspaceId, [
    { auction: 204, supplierPartyId: 7002, method: "learned", methodVersion: "k2-1", rate: "89.5590" },
    { auction: 208, supplierPartyId: null, method: "national-rule", methodVersion: "rule-1", rate: "90.4500" },
  ]);
}

/**
 * 셋째 사업장은 202에서 모델의 칸(0.9925)을 받은 뒤 해지했다. 다른 계정은 202에서 첫째와 같은 사업자번호로 0.9990을, 203에서 우리에게 없는
 * 사업자번호로 모델의 칸을 받았다. 우리 계정도 202의 번호를 화면에서 봤다.
 */
async function revokeThirdAndRecordElsewhere(owner: TestSql, ids: readonly string[]): Promise<void> {
  const [first, unknown] = [PAST_SPLIT_BUSINESS_NUMBERS[0], "9000000040"];
  const members = await owner<{ workspace: string; business: string; number: string }[]>`
    with other as (insert into app.workspace (name) values ('다른 계정') returning workspace_id)
    insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
    select other.workspace_id, number, (select min(principal_id) from app.principal)
      from other cross join (values (${first}), (${unknown})) line (number)
    returning workspace_id::text as workspace, registered_business_id::text as business, business_number as number`;
  const ours = await workspaceOf(owner, ids[2]!);
  const memberOf = (number: string) => {
    const { workspace, business } = members.find((member) => member.number === number)!;
    return { workspaceId: workspace, businessId: business, businessNumber: number };
  };
  await recordTickets(owner, [
    { workspaceId: ours, businessId: ids[2]!, businessNumber: PAST_SPLIT_BUSINESS_NUMBERS[2], auction: 202, sequence: 1, cell: 9925 },
    { ...memberOf(first), auction: 202, sequence: 2, cell: 9990 },
    { ...memberOf(unknown), auction: 203, sequence: 1, cell: 9925 },
  ], "2026-09-08T00:00:00Z");
  await recordSeen(owner, ours, [{ auction: 202, supplierPartyId: 7001, method: "learned", methodVersion: "k2-1", rate: "89.9100" }]);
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

/** 새 첫 화면이 보내는 꼴이다. SQL이 가장 많이 나간다. */
const HOME_INCLUDE = ["region", "collected", "closing-today"] as const;

/** 홈·결과 기간·값 방식 집계가 센 9월 숫자다. 셋이 같은 수를 내는지 함께 본다. */
async function septemberOf(server: Server, ids: readonly string[]) {
  const home = await read(server, myHomeV2Operations.getMyHome, { path: undefined, query: { include: [...HOME_INCLUDE] } });
  // 시·도 이름과 마감 시각까지 읽은 요청이라야 가장 많은 SQL 수를 잰 것이다.
  expect([home.region?.sido.code, home.openingDay.kind === "rows" && home.openingDay.today]).toEqual(["48", true]);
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
  // 사업장 하나를 고른 홈은 줄을 계정 전부로 읽지만, 숫자는 같은 사업장을 고른 결과 화면과 같아야 한다.
  const businessId = [ids[0]!];
  const homeOfOne = (await read(server, myHomeV2Operations.getMyHome, { path: undefined, query: { businessId, include: [...HOME_INCLUDE] } })).replayWins;
  const periodsOfOne = await read(server, myResultPeriodsV1Operations.getMyResultPeriods, { path: undefined, query: { businessId } });
  const figuresOfOne = homeOfOne.kind === "counted" ? september(homeOfOne.months)?.figures : undefined;
  expect(september(periodsOfOne.months)?.figures.replay).toMatchObject({ kind: "counted", compared: figuresOfOne?.compared, won: figuresOfOne?.replayWon });
  return {
    selected, k2: methodOf("k2"), selectedSource: wins.selectedSource,
    versions: [home.basis.calculationVersion, periods.meta.calculationVersion, wins.basis.calculationVersion],
  };
}

/** `공고마다 [첫째, 둘째, 셋째]`의 기대값이다. 값이 없는 자리는 null이다. */
const expected = (ids: readonly string[], byAuction: Readonly<Record<number, readonly (string | null)[]>>): Record<string, string> =>
  Object.fromEntries(Object.entries(byAuction).flatMap(([auction, values]) => values.flatMap((value, index) => value === null ? [] : [[`${auction}:${ids[index]}`, value]])));

describe("지난 값 나누기 HTTP(PostgreSQL)", () => {
  test("모든 화면이 받은 번호와 번호표 규칙의 값을 똑같이 내고, 이 계정이 열지 않은 공고의 번호와 사업자번호가 다른 번호는 쓰지 않는다", async () => {
    await pastValueSplitDatabase.withDatabase(async (database) => {
      let ids: readonly string[] = [];
      // 201과 205는 첫째가, 202는 둘째가 먼저다. 셋째는 많이 넣지 않아 늘 마지막이다. 다음 값은 앞선 업체의 목록에서 차례로 받는다.
      const [own, next, third] = ["89.4330 true", "91.6380 false", "91.6470 false"];
      const settled: Readonly<Record<number, readonly (string | null)[]>> = {
        201: [own, next, third], 202: [next, own, third], 203: [null, own], 204: ["89.7300 false", "89.5590 true"], 205: [own, next, third], 208: [null, null, "90.4500 false"],
      };
      await serve(database, async (server) => {
        ids = await registerAll(server, database);
        await recordOwnTickets(database.owner, ids);
        await moveRoster(database.owner, 208, "away");
        // 투찰 명단이 아직 없는 208을 먼저 물어도 빈 답이 남지 않아, 명단이 들어오면 바로 값이 나온다.
        const { values: [early] } = await read(server, myAuctionReplayValuesV1Operations.getMyAuctionReplayValues, {
          path: undefined, query: { businessId: ids[2]!, auctionId: ["208"] },
        });
        expect(early?.replay).toMatchObject({ state: "none" });
        await moveRoster(database.owner, 208, "back");
        // K2가 없고 번호도 보지 않은 206, 목록이 아직 없는 207, 오늘 개찰해 성적이 아직 없는 209는 계산 전이고, 다른 공고의 값은 그대로 나온다.
        expect(Object.fromEntries(await agreedValues(server, ids))).toEqual(expected(ids, settled));
        const waiting = await septemberOf(server, ids);
        expect(waiting.selected).toMatchObject({ compared: 6, replayWon: 5, won: 0 });
        expect(waiting.selectedSource).toEqual({ method: null, months: [{ month: "2026-09", method: null }] });
        expect(waiting.versions.every((version) => version.endsWith("+past-split-3"))).toBe(true);

        // 재생 작업이 목록을 채우면 서버를 다시 띄우지 않아도 값이 나온다.
        await fillMissingLists(database.owner);
        const filled = await agreedValues(server, ids);
        expect(Object.fromEntries(filled)).toEqual(expected(ids, { ...settled, 207: [own, next] }));
        expect((await septemberOf(server, ids)).selected).toMatchObject({ compared: 7, replayWon: 6, won: 0 });
        // 사업장 하나만 골라도 값은 계정 전부로 나눈 값이다.
        const only = await read(server, myResultAuctionsV1Operations.listMyResultAuctions, {
          path: undefined, query: { businessId: [ids[0]!], fromMonth: "2026-09", throughMonth: "2026-09" },
        });
        const alone = shownOf(only.rows.flatMap((row) => row.mine.map((mine) => [row.auctionId, mine.businessId, mine.methods.selected] as const)));
        expect(Object.fromEntries(alone)).toEqual(Object.fromEntries([...filled].filter(([key]) => key.endsWith(`:${ids[0]}`))));
      });

      // 공고가 올라온 달 뒤에 개찰한 회차가 늘어도 값이 그대로다. 보관한 답이 없는 새 서버로 다시 계산한다.
      await addSeptemberRound(database.owner, 301);
      await serve(database, async (server) => {
        expect(Object.fromEntries(await agreedValues(server, ids))).toEqual(expected(ids, { ...settled, 207: [own, next] }));
      });

      // 모델을 다시 계산해 K2가 모두 바뀌어도 번호를 받은 공고는 받은 값 그대로다.
      await publishNextScores(database.owner, 9925);
      await serve(database, async (server) => {
        const now = "89.3250 true";
        expect(Object.fromEntries(await agreedValues(server, ids))).toEqual(expected(ids, {
          ...settled, 201: [now, next, third], 202: [next, now, third], 203: [null, now], 205: [now, next, third],
        }));
      });

      // 해지한 사업장의 번호와 다른 계정의 모르는 사업자번호는 지난 값에 끼지 않는다. 다른 계정에서 받은 번호는 사업자번호가 같을 때만 이어받는다.
      await revokeThirdAndRecordElsewhere(database.owner, ids);
      await serve(database, async (server) => {
        const values = await agreedValues(server, ids.slice(0, 2));
        expect([0, 1].map((business) => values.get(`202:${ids[business]}`))).toEqual(["89.9100 false", "89.3250 true"]);
        expect(values.get(`203:${ids[1]}`)).toBe("89.3250 true");
      });
    });
    await pastValueSplitDatabase.expectOwnedContainersCleanedUp();
  }, 300_000);
});
