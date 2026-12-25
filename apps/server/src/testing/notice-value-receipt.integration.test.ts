// docker PostgreSQL이 필요한 통합 테스트다. 여러 계정이 한 공고의 값을 받을 때 사이트(상세·목록·학교 화면)와 확장이 같은 값을 보이는지, 다른 계정이 받은 사실이
// 응답과 로그에 드러나지 않는지, 스위치를 끄면 원래 응답으로 돌아가는지를 실제 HTTP로 본다(ADR 0147, #1434). 동시 요청은 `notice-value-split.integration.test.ts`가 본다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import {
  auctionV1Operations, meV1Operations, myAuctionV1Operations, myBidBoardV1Operations, myBusinessBidValueV1Operations, myNoticeValuesV1Operations,
} from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { unobservedBusinessNumber, withAccountDatabase } from "../../fixtures/account.fixture";
import type { TestSql } from "../../fixtures/disposable-database.fixture";
import { JOURNEY_AUCTIONS, JOURNEY_FIRMS, newFirmJourneySeed } from "../../fixtures/new-firm-journey.fixture";
import { createApp } from "../bootstrap/create-app";
import type { SessionAuthenticator } from "../platform/auth/session-authenticator";
import { parseEnvironment } from "../platform/config/environment";

const NOW = Temporal.Instant.from("2026-12-10T05:00:00Z");
const origin = "http://localhost:3000";
const { floor90, floor88, floor90NoBase } = JOURNEY_AUCTIONS;
const auctionId = String(floor90.attemptId);
/** 학습 맞춤 값(89.370%)을 원으로 옮긴 금액이다. 기록 많은 업체가 나누지 않을 때 받는 값이다. */
const LEARNED_WON = "3539052.00";
const money = /^\d+\.\d{2}$/u;

/** 요청마다 다른 사람으로 로그인한 것과 같게 한다. 고르는 것은 guard의 입력뿐이고 guard와 응답 경로는 배포와 같다. */
const authenticator: SessionAuthenticator = {
  authenticate: async (headers) => {
    const subject = headers.get("x-test-subject");
    return subject === null ? null : { subject, displayName: subject, email: `${subject}@example.com` };
  },
};

interface Account {
  readonly subject: string;
  readonly businessIds: readonly string[];
}

async function withServer(databaseUrl: string, split: "off" | "notice", run: (server: Server) => Promise<void>): Promise<string[]> {
  const lines: string[] = [];
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", CORS_ORIGINS: origin, DATABASE_URL: databaseUrl, EATBID_VALUE_SPLIT: split }),
    clock: fixedClock(NOW),
    logWriter: (line) => lines.push(line),
    databaseReadiness: { isReady: () => true },
    sessionAuthenticator: authenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
  return lines;
}

async function read(server: Server, account: Account, path: string) {
  const response = await request(server).get(path).set("x-test-subject", account.subject);
  expect([path, response.status]).toEqual([path, 200]);
  return response.body;
}

const receivePath = (id = auctionId) => myAuctionV1Operations.receiveMyAuctionValues.buildPath({ path: { auctionId: id } });
const receive = (server: Server, account: Account, businessIds: readonly string[], id = auctionId) =>
  request(server).post(receivePath(id)).set("x-test-subject", account.subject).set("origin", origin).send({ businessIds });

async function openAccount(server: Server, owner: TestSql, subject: string, numbers: readonly string[], options: { readonly pass: boolean } = { pass: true }): Promise<Account> {
  const post = (path: string) => request(server).post(path).set("x-test-subject", subject).set("origin", origin);
  const { body } = await post(meV1Operations.initializeCurrentAccount.buildPath({ path: undefined }));
  if (options.pass) {
    await owner.unsafe(`insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
      values (${BigInt(body.workspace.workspaceId)}, '${NOW.subtract({ hours: 240 })}', '${NOW.add({ hours: 2400 })}', 'pilot', ${BigInt(body.principalId)},
              '${NOW.subtract({ hours: 240 })}')`);
  }
  const businessIds: string[] = [];
  for (const businessNumber of numbers) {
    const registered = await post(meV1Operations.listMyBusinesses.buildPath({ path: undefined })).send({ businessNumber });
    expect(registered.status).toBe(201);
    businessIds.push(registered.body.business.businessId);
  }
  return { subject, businessIds };
}

/** 이 계정이 볼 수 있는 응답 전부다. `asks`가 참이면 새 화면과 확장처럼 새 상태를 묻고, 거짓이면 배포된 옛 화면처럼 묻는다. */
async function everything(server: Server, account: Account, asks: boolean) {
  const id = { auctionId };
  return {
    list: await read(server, account, myNoticeValuesV1Operations.getMyNoticeValues.buildPath({ path: undefined, query: { ids: [auctionId], ...(asks ? { include: ["not-opened"] } : {}) } })),
    detail: await read(server, account, myAuctionV1Operations.getMyAuctionOutcome.buildPath({ path: id, query: { include: ["before-opening", ...(asks ? ["not-received"] : [])] } })),
    school: await read(server, account, myAuctionV1Operations.getMyAuctionBidValues.buildPath({ path: id, query: asks ? { include: ["not-opened"] } : {} })),
    board: await read(server, account, myBidBoardV1Operations.getMyBidBoard.buildPath({
      path: undefined, query: { areaBasis: "business", include: ["business-cells", "business-values", "learned-pick", "morning-habit", ...(asks ? ["not-opened"] : [])] },
    })),
    position: await read(server, account, auctionV1Operations.bidPosition.buildPath({ path: id, query: {} })),
    extension: await Promise.all(account.businessIds.map((businessId) => read(server, account, myBusinessBidValueV1Operations.getMyBusinessBidValue.buildPath({
      path: { businessId }, query: { bidNo: floor90.bidNo, include: ["business-value", ...(asks ? ["not-received"] : [])] },
    })))),
  };
}
type Everything = Awaited<ReturnType<typeof everything>>;

/** 값이면 원 금액, 아니면 상태다. */
const cellText = (cell: { state: string; position?: { amount: { amount: string } } }): string => cell.state === "value" ? cell.position!.amount.amount : cell.state;
const listCells = (seen: Everything): string[] => seen.list.rows[0].businesses.map((entry: { cell: never }) => cellText(entry.cell));
const detailCells = (seen: Everything): string[] => seen.detail.beforeOpening.rows.map((row: { eatbid: never }) => cellText(row.eatbid));
const extensionCells = (seen: Everything): string[] => seen.extension.map((body) => cellText(body.value));
const schoolCells = (seen: Everything): string[] => seen.school.cells.map((entry: { cell: never }) => cellText(entry.cell));
const boardCells = (seen: Everything): string[] => seen.board.rows
  .find((row: { auctionId: string }) => row.auctionId === auctionId).businessCells.map((entry: { cell: never }) => cellText(entry.cell));

/** 화면 다섯과 확장의 값 칸이다. */
const allCells = (seen: Everything): string[][] => [listCells, schoolCells, boardCells, detailCells, extensionCells].map((cells) => cells(seen));

const assignmentCount = async (owner: TestSql) => (await owner.unsafe("select count(*)::int as lines from app.value_split_assignment"))[0]!["lines"];

describe("공고 전체로 나눈 값의 HTTP 경계", () => {
  test("받은 값은 사이트와 확장이 같고, 다른 계정이 받은 사실은 응답과 로그에 없으며, 스위치를 끄면 원래 값이다", async () => {
    await withAccountDatabase(async ({ apiUrl, owner }) => {
      await owner.unsafe(newFirmJourneySeed(NOW));
      let early!: Account;
      let newcomer!: Account;
      let beforeSwitch!: Everything;
      await withServer(apiUrl, "off", async (server) => {
        early = await openAccount(server, owner, "early", [JOURNEY_FIRMS.many.businessNumber]);
        beforeSwitch = await everything(server, early, false);
        for (const cells of allCells(beforeSwitch)) expect(cells).toEqual([LEARNED_WON]);
        newcomer = await openAccount(server, owner, "newcomer", [JOURNEY_FIRMS.few.businessNumber]);
        expect(listCells(await everything(server, newcomer, false))[0]).toMatch(money);
      });

      let mine!: Account;
      let twin!: Account;
      let pair!: Account;
      let untouched!: Everything;
      let received: string[] = [];
      const logs = await withServer(apiUrl, "notice", async (server) => {
        mine = await openAccount(server, owner, "mine", [JOURNEY_FIRMS.many.businessNumber]);
        twin = await openAccount(server, owner, "twin", [JOURNEY_FIRMS.many.businessNumber]);
        pair = await openAccount(server, owner, "pair", [JOURNEY_FIRMS.none.businessNumber, unobservedBusinessNumber]);

        // 켜기 전에 업체 값을 본 공고는 눌러도 본 값 그대로고, 나눈 값으로 세지 않는다.
        expect(allCells(await everything(server, early, false))).toEqual(allCells(beforeSwitch));
        expect((await receive(server, early, early.businessIds)).body).toEqual({ state: "open", businesses: [{ businessId: early.businessIds[0], result: "received" }] });
        expect(allCells(await everything(server, early, false))).toEqual(allCells(beforeSwitch));
        // 전국 규칙 값은 모두에게 같은 값이라 업체 값으로 치지 않는다. 그 값만 본 고객은 켠 뒤 눌러서 받는다.
        expect(listCells(await everything(server, newcomer, true))).toEqual(["not-opened"]);
        expect(await assignmentCount(owner)).toBe(0);

        // 받기 전에는 상태만 있고, 몇 번을 열어 보아도 아무것도 배정하지 않는다.
        untouched = await everything(server, mine, true);
        expect([listCells(untouched), schoolCells(untouched), boardCells(untouched)]).toEqual([["not-opened"], ["not-opened"], ["not-opened"]]);
        expect([detailCells(untouched), extensionCells(untouched)]).toEqual([["not-received"], ["not-received"]]);
        const old = await everything(server, mine, false);
        for (const cells of [listCells, schoolCells, boardCells, detailCells, extensionCells]) expect(cells(old)).toEqual(["not-computed"]);
        expect(await assignmentCount(owner)).toBe(0);

        // 다른 계정이 먼저 받아도 아직 누르지 않은 계정의 응답은 한 글자도 바뀌지 않는다.
        const both = await receive(server, pair, pair.businessIds);
        expect(both.body).toEqual({ state: "open", businesses: pair.businessIds.map((businessId) => ({ businessId, result: "received" })) });
        expect(await everything(server, mine, true)).toEqual(untouched);

        // 누른 뒤에는 화면 다섯과 확장이 같은 금액이다.
        expect((await receive(server, mine, mine.businessIds)).body).toEqual({ state: "open", businesses: [{ businessId: mine.businessIds[0], result: "received" }] });
        const opened = await everything(server, mine, true);
        const [amount] = listCells(opened);
        expect(amount).toMatch(money);
        for (const cells of [schoolCells, boardCells, detailCells, extensionCells]) expect(cells(opened)).toEqual([amount!]);
        expect(opened.detail.beforeOpening.rows[0].eatbid.modelId).toBe("received");
        const pairSeen = await everything(server, pair, true);
        expect(detailCells(pairSeen)).toEqual(listCells(pairSeen));
        expect(extensionCells(pairSeen)).toEqual(listCells(pairSeen));
        received = [amount!, ...listCells(pairSeen)];
        expect(received.filter((value) => !money.test(value))).toEqual([]);
        expect(new Set(received).size).toBe(3);

        // 같은 사업자번호를 등록한 다른 계정은 같은 금액이고, 그 계정이 받아도, 다시 눌러도 내 응답은 그대로다.
        await receive(server, twin, twin.businessIds);
        expect(listCells(await everything(server, twin, true))).toEqual([amount!]);
        await receive(server, mine, mine.businessIds);
        expect(await everything(server, mine, true)).toEqual(opened);
        expect(await everything(server, pair, true)).toEqual(pairSeen);
        expect(await assignmentCount(owner)).toBe(4);
      });
      const logged = logs.join("\n");
      expect(logged).not.toContain("area_value_list_warm_failed");
      for (const secret of [...received, ...received.map((value) => value.replace(".00", "")), JOURNEY_FIRMS.many.businessNumber, JOURNEY_FIRMS.none.businessNumber]) {
        expect([secret, logged.includes(secret)]).toEqual([secret, false]);
      }

      await withServer(apiUrl, "off", async (server) => {
        expect(await everything(server, early, false)).toEqual(beforeSwitch);
        const original = await everything(server, mine, false);
        for (const cells of [listCells, schoolCells, boardCells, detailCells, extensionCells]) expect(cells(original)).toEqual([LEARNED_WON]);
        // 받기 전 응답에는 나누지 않은 값이 어느 칸에도 없었다. 보였다면 받은 값과 견줄 수 있다.
        const picked = original.position.marketPick.result.single.amount.amount;
        expect(picked).toMatch(money);
        for (const own of [LEARNED_WON, picked]) expect([own, JSON.stringify(untouched).includes(own)]).toEqual([own, false]);
        expect(await assignmentCount(owner)).toBe(4);
      });
    });
  }, 300_000);

  test("받을 수 없는 공고와 계정은 까닭으로 답하고, 거절한 요청은 아무것도 배정하지 않는다", async () => {
    await withAccountDatabase(async ({ apiUrl, owner }) => {
      await owner.unsafe(newFirmJourneySeed(NOW));
      await withServer(apiUrl, "notice", async (server) => {
        const mine = await openAccount(server, owner, "mine", [JOURNEY_FIRMS.many.businessNumber]);
        const other = await openAccount(server, owner, "other", [JOURNEY_FIRMS.few.businessNumber]);
        const lapsed = await openAccount(server, owner, "lapsed", [JOURNEY_FIRMS.few.businessNumber], { pass: false });
        const resultOf = async (account: Account, id: string) => (await receive(server, account, account.businessIds, id)).body.businesses[0].result;
        expect(await resultOf(mine, String(floor88.attemptId))).toBe("floor-rate-excluded");
        expect(await resultOf(mine, String(floor90NoBase.attemptId))).toBe("not-computed");
        expect(await resultOf(lapsed, auctionId)).toBe("no-pass");
        expect((await receive(server, mine, mine.businessIds, "839999")).body).toEqual({ state: "not-open" });

        // 남의 사업장과 없는 사업장의 응답이 같아야 번호를 바꿔 가며 다른 고객이 있는지 알아낼 수 없다.
        const [theirs, nobody] = [await receive(server, mine, [...mine.businessIds, ...other.businessIds]), await receive(server, mine, ["9223372036854775807"])];
        expect(theirs.status).toBe(403);
        const { requestId: _theirs, ...theirProblem } = theirs.body;
        const { requestId: _nobody, ...nobodyProblem } = nobody.body;
        expect(theirProblem).toEqual(nobodyProblem);

        const send = () => request(server).post(receivePath()).send({ businessIds: mine.businessIds });
        expect((await send().set("origin", origin)).status).toBe(401);
        expect((await send().set("x-test-subject", "mine")).status).toBe(403);
        expect((await send().set("x-test-subject", "mine").set("origin", "https://elsewhere.example")).status).toBe(403);
        expect((await receive(server, mine, [])).status).toBe(400);
        expect(await assignmentCount(owner)).toBe(0);
      });
    });
  }, 300_000);
});
