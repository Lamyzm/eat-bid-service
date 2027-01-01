// docker PostgreSQL이 필요한 통합 테스트다. 하루치 합성 공고(`opening-day.fixture.ts`) 위에 실제 서버를 띄워 개찰 하루와 개찰일 목록 네 operation(#1293)을
// 부른다. 여기서만 확인되는 것은 SQL과 HTTP다 — 공개 전 공고의 값이 자료에 있어도 응답에 안 나가는지, 하한과의 거리가 원 금액에서 정확히 나오는지,
// 장부·홈·달력과 같은 수와 값을 내는지, ETag로 다시 받지 않는지.
import { describe, expect, test } from "bun:test";
import request from "supertest";
import {
  auctionLedgerV1Operations,
  auctionRostersV1Operations,
  intakeOpeningsV1Operations,
  meV1Operations,
  myOpeningDayV1Operations,
  openingDayV1Operations,
  type OpeningDayV1Response,
} from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import {
  OPENING_DAY,
  OPENING_DAY_BUSINESS_NUMBER,
  OPENING_DAY_NOW,
  OPENING_DAY_ROUND_BUILD_ID,
  OPENING_DAY_SCORE_BUILD_ID,
  openingDayDatabase,
} from "../../fixtures/opening-day.fixture";
import type { DisposableDatabase } from "../../fixtures/disposable-database.fixture";
import { createBareAccount } from "../../fixtures/auth-session.fixture";
import { anonymousSessionAuthenticator, signedInSessionAuthenticator, testSubject } from "../../fixtures/session-authenticator.fixture";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { SessionAuthenticator } from "../platform/auth/session-authenticator";

const origin = "http://localhost:3000";
const krw = (amount: string) => ({ amount, currency: "KRW" });
const percent = (value: string) => ({ value, unit: "percentage-points" });
const dayPath = (sido?: string, day = OPENING_DAY) =>
  openingDayV1Operations.getOpeningDay.buildPath({ path: { day }, query: sido === undefined ? {} : { sido } });
const myDayPath = (day = OPENING_DAY) => myOpeningDayV1Operations.getMyOpeningDay.buildPath({ path: { day } });
const daysPath = openingDayV1Operations.listOpeningDays.buildPath({ path: undefined });
const myDaysPath = (businessId?: string[]) =>
  myOpeningDayV1Operations.listMyOpeningDays.buildPath({ path: undefined, query: businessId === undefined ? {} : { businessId } });

type AuctionRow = { readonly auctionId: string; readonly state: string } & Readonly<Record<string, unknown>>;

/** 공고문의 칸이다. 공개 전 공고와 유찰에는 이 밖의 칸이 없어야 한다. */
const NOTICE_KEYS = [
  "auctionId", "baseAmount", "floorRate", "itemLabel", "organizationLabel", "scheduledOpeningAt", "sidoCodeValueId", "sigunguCodeValueId", "state",
  "title",
];

/** 점 글의 자리는 공고의 자리와 같다. 공고 id로 찾기 쉽게 붙인다. */
function pointsById(body: OpeningDayV1Response): ReadonlyMap<string, readonly [string | undefined, string | undefined]> {
  const { aboveFloor, belowFloor } = body.submittedPoints;
  expect([aboveFloor.length, belowFloor.length]).toEqual([body.auctions.length, body.auctions.length]);
  return new Map(body.auctions.map((auction, index) => [auction.auctionId, [aboveFloor[index], belowFloor[index]]]));
}

const total = (counts: Readonly<Record<string, number>>): number => Object.values(counts).reduce((sum, count) => sum + count, 0);

async function serve(
  database: DisposableDatabase,
  work: (server: Awaited<ReturnType<Awaited<ReturnType<typeof createApp>>["listen"]>>) => Promise<void>,
  options: { readonly now?: string; readonly sessionAuthenticator?: SessionAuthenticator } = {},
): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: database.apiUrl }),
    clock: fixedClock(Temporal.Instant.from(options.now ?? OPENING_DAY_NOW)),
    logWriter: () => undefined,
    sessionAuthenticator: options.sessionAuthenticator ?? signedInSessionAuthenticator,
  });
  try {
    await work(await runtime.listen(0, "127.0.0.1"));
  } finally {
    await runtime.shutdown();
  }
}

describe("개찰 하루 HTTP(PostgreSQL)", () => {
  test("명단이 공개된 공고에만 결과를 싣고, 홈·달력·장부·내 값이 같은 하루를 말한다", async () => {
    await openingDayDatabase.withDatabase(async (database) => {
      await serve(database, async (server) => {
        const response = await request(server).get(dayPath());
        expect(response.status).toBe(200);
        const rows = new Map((response.body.auctions as AuctionRow[]).map((row) => [row.auctionId, row]));

        // 격리(109)·취소(110)·KST 하루 바깥(111·112)은 없고, 개찰 예정 시각 순이다. 명단이 1곳인 103과 빈 명단을 받은 113을 유찰이라 하지 않는다.
        expect([...rows].map(([id, row]) => [id, row.state])).toEqual([
          ["101", "awarded"], ["102", "awarded"], ["114", "awarded"], ["103", "unknown"], ["104", "failed"], ["105", "unknown"], ["115", "awarded"],
          ["106", "roster-pending"], ["113", "roster-pending"], ["107", "roster-pending"], ["108", "scheduled"],
        ]);

        // 낙찰 %는 명단에 적힌 9,012,000.50원 ÷ 기초금액이다. 투찰률 90.573%에서 환산하면 90.1201이라 명단의 %와 어긋난다.
        // eaT 판정을 그대로 낸다. 하한 이상 최저가(8,960,000원)로 다시 셈하지 않는다. 철회한 업체도 세고, 금액을 관측하지 못한 줄은 그 수를 따로 낸다.
        expect(rows.get("101")).toEqual({
          state: "awarded", auctionId: "101", title: "합성 공고 101", organizationLabel: "가온중학교", itemLabel: "육류",
          sidoCodeValueId: "11", sigunguCodeValueId: "21", scheduledOpeningAt: "2026-09-10T00:00:00Z",
          baseAmount: krw("10000000.00"), floorRate: percent("90.000"), floorBaseRate: percent("89.5500"),
          bidderCount: 7, unobservedAmountCount: 1, belowFloorCount: 1, award: { name: "업체 라", baseRate: percent("90.1200") },
        });
        // 그림은 명단에서 낙찰 줄을 이 %로 찾는다.
        const rosters = await request(server).get(auctionRostersV1Operations.listAuctionRosters.buildPath({ path: undefined, query: { ids: ["101"] } }));
        const awardedRow = (rosters.body.rosters[0].rows as { name: string; rate: unknown }[]).find((row) => row.name === "업체 라")!;
        expect(rows.get("101")!.award).toMatchObject({ baseRate: awardedRow.rate });
        const points = pointsById(response.body);
        // 하한 8,955,000원에서 100원이 한 칸이다. 위: 20(철회), 50(둘이 한 칸), 570.005→570, 1450. 아래: 50.
        expect(points.get("101")).toEqual(["20,30,520,880", "50"]);
        expect(rows.get("102")).toMatchObject({ bidderCount: 1, belowFloorCount: 0, award: { name: "업체 나" } });
        expect(points.get("102")).toEqual(["450", ""]);

        // 낙찰값과 하한이 셋째 자리까지 같아도 위·아래는 원 금액으로 정한다. 하한과 같은 값과 1원 높은 값은 위, 0.01원 낮은 값은 아래다.
        expect(rows.get("114")).toMatchObject({
          floorBaseRate: percent("89.5500"), belowFloorCount: 1, bidderCount: 5, award: { name: "업체 다", baseRate: percent("89.5500") },
        });
        expect(points.get("114")).toEqual(["0,100", "0"]);

        // 예정가격이 단가면 하한을 옮길 수 없다. 낙찰과 업체 수는 말하고 하한미달 수와 점은 만들지 않는다.
        expect(rows.get("115")).toMatchObject({ floorBaseRate: null, belowFloorCount: null, bidderCount: 1, award: { name: "업체 나", baseRate: null } });
        expect(rows.get("103")).toMatchObject({ bidderCount: 1, belowFloorCount: 0 });
        expect(rows.get("105")).toMatchObject({ sidoCodeValueId: null, bidderCount: 2 });
        for (const id of ["103", "104", "105", "115", "106", "113", "107", "108"]) expect(points.get(id)).toEqual(["", ""]);

        // 유찰과 공개 전 공고는 자료에 명단과 낙찰이 있어도 칸 자체가 없다.
        for (const id of ["104", "106", "113", "107", "108"]) expect(Object.keys(rows.get(id)!).sort()).toEqual(NOTICE_KEYS);

        expect(response.body.bySido).toEqual([
          { sidoCodeValueId: "11", counts: { scheduled: 1, rosterPending: 1, failed: 0, awarded: 3, unknown: 1 } },
          { sidoCodeValueId: "12", counts: { scheduled: 0, rosterPending: 2, failed: 1, awarded: 1, unknown: 0 } },
          { sidoCodeValueId: null, counts: { scheduled: 0, rosterPending: 0, failed: 0, awarded: 0, unknown: 1 } },
        ]);
        expect((response.body.regions as { label: string }[]).map((region) => region.label).sort()).toEqual(["가온도", "가온시", "나래도"]);
        expect(response.body.meta).toMatchObject({ asOf: OPENING_DAY_NOW, lineage: { buildId: OPENING_DAY_ROUND_BUILD_ID.toString() } });

        // 홈의 오늘 전국 개찰 수와 같은 공고를 센다. 두 조회는 모듈이 달라 SQL을 나눠 쓰지 못하므로 두 응답의 수를 맞대어 지킨다.
        const home = await request(server).get(intakeOpeningsV1Operations.getIntakeOpenings.buildPath({ path: undefined }));
        expect(home.body).toMatchObject({ kind: "rows", day: OPENING_DAY, today: true, total: rows.size });
        const homeCounts = (home.body.bySido.sidos as { sido: { codeValueId: string }; count: number }[]).map((entry) => [entry.sido.codeValueId, entry.count]);
        const dayCounts = (response.body as OpeningDayV1Response).bySido.map((entry) => [entry.sidoCodeValueId, total(entry.counts)]);
        expect(dayCounts).toEqual([...homeCounts, [null, home.body.bySido.unknownRegionCount]]);

        // 달력의 수는 그날을 열었을 때의 수와 같다. 앞날의 마지막 순간(111)은 앞날이고, 오늘 뒤의 공고(112)는 없다. 목록의 첫날은 첫 순간(116)부터이고
        // 그 앞(117)은 없다.
        const calendar = await request(server).get(daysPath);
        expect(calendar.status).toBe(200);
        expect(calendar.headers["cache-control"]).toBe("private, no-store");
        expect(calendar.body).toMatchObject({ from: "2025-09-10", to: OPENING_DAY });
        expect(calendar.body.days).toEqual([
          { day: "2025-09-10", total: 1, awardedCount: 0, bySido: [{ sidoCodeValueId: "12", count: 1 }] },
          { day: "2026-09-09", total: 1, awardedCount: 1, bySido: [{ sidoCodeValueId: "11", count: 1 }] },
          { day: OPENING_DAY, total: rows.size, awardedCount: 4, bySido: dayCounts.map(([sidoCodeValueId, count]) => ({ sidoCodeValueId, count })) },
        ]);

        // 시도를 고르면 줄만 좁아지고 단추의 수는 그대로다.
        const one = await request(server).get(dayPath("12"));
        expect((one.body.auctions as AuctionRow[]).map((row) => row.auctionId)).toEqual(["104", "115", "106", "113"]);
        expect(one.body.bySido).toEqual(response.body.bySido);
        expect(one.body.sidoCodeValueId).toBe("12");

        // 브라우저가 두고 다시 물을 수 있고, 하루의 사실이 그대로면 본문 없이 304다.
        const tag = response.headers.etag as string;
        expect(response.headers["cache-control"]).toBe("private, no-cache");
        expect(response.headers.vary).toContain("Cookie");
        expect(tag).toStartWith('W/"');
        const unchanged = await request(server).get(dayPath()).set("if-none-match", tag);
        expect([unchanged.status, unchanged.text]).toEqual([304, ""]);
        expect(one.headers.etag).not.toBe(tag);

        const impossible = await request(server).get(dayPath(undefined, "2026-02-30"));
        expect([impossible.status, impossible.body.code]).toEqual([400, "VALIDATION_ERROR"]);
        // 실패는 저장하지 않는다.
        expect(impossible.headers["cache-control"]).toBe("private, no-store");
        // 달력의 첫날은 열리고 그 전날은 공고(117)가 있어도 열리지 않는다.
        const first = await request(server).get(dayPath(undefined, "2025-09-10"));
        expect((first.body.auctions as AuctionRow[]).map((row) => row.auctionId)).toEqual(["116"]);
        const earlier = await request(server).get(dayPath(undefined, "2025-09-09"));
        expect([earlier.status, earlier.body.code]).toEqual([400, "VALIDATION_ERROR"]);

        // 내 사업장이 넣은 값이다. 넣지 않은 공고(102), 공개 전 공고(107·108), 격리된 공고(109)는 다시 계산한 값이 있어도 줄이 없다.
        await createBareAccount(database.api, testSubject.subject);
        const registered = await request(server).post(meV1Operations.registerMyBusiness.buildPath({ path: undefined }))
          .set("origin", origin).send({ businessNumber: OPENING_DAY_BUSINESS_NUMBER });
        expect(registered.status).toBe(201);
        const businessId = registered.body.business.businessId as string;
        const own = await request(server).get(myDayPath());
        expect(own.status).toBe(200);
        expect(own.headers["cache-control"]).toBe("private, no-store");
        expect(own.body.basis).toEqual({
          roundSummaryBuildId: OPENING_DAY_ROUND_BUILD_ID.toString(),
          replayBuild: { buildId: OPENING_DAY_SCORE_BUILD_ID.toString(), computedAt: "2026-09-10T00:50:00Z" },
        });
        expect(own.body.rows).toHaveLength(1);
        expect(own.body.rows[0]).toMatchObject({
          auctionId: "101", businessId, representative: true, submittedAmount: krw("8960000.00"), awardedAmount: krw("9012000.50"), rank: 2,
        });

        // 같은 공고의 결과 화면 장부(`include=replay`)와 넣은 값·결과·다시 계산한 값·하한이 같다(ADR 0128 결정 3).
        const ledger = await request(server).get(auctionLedgerV1Operations.getBusinessAuctionLedger.buildPath({
          path: { businessId }, query: { fromMonth: "2026-09", throughMonth: "2026-09", include: ["replay"] },
        }));
        expect(ledger.status).toBe(200);
        const ledgerRow = (ledger.body.rows as (AuctionRow & { floor: { rate: unknown }; outcome: { winning: { rate: unknown } } })[]).find((row) => row.auctionId === "101")!;
        expect(own.body.rows[0]).toMatchObject({ own: ledgerRow.own, replay: ledgerRow.replay });
        expect(rows.get("101")!.floorBaseRate).toEqual(ledgerRow.floor.rate);
        expect(rows.get("101")!.award).toMatchObject({ baseRate: ledgerRow.outcome.winning.rate });

        // 내 달력은 명단이 공개된 내 공고만 센다. 107은 아직 공개 전이라 세지 않는다.
        const mine = await request(server).get(myDaysPath());
        expect(mine.status).toBe(200);
        expect(mine.body.days).toEqual([
          { day: "2026-09-09", total: 1, bySido: [{ sidoCodeValueId: "11", count: 1 }] },
          { day: OPENING_DAY, total: 1, bySido: [{ sidoCodeValueId: "11", count: 1 }] },
        ]);
        expect((await request(server).get(myDaysPath([businessId]))).body.days).toEqual(mine.body.days);
        expect((await request(server).get(myDaysPath(["999999"]))).status).toBe(403);

        // 공개 응답은 계정을 모른다. 사업장을 등록해도 하루의 본문과 태그가 그대로다.
        const again = await request(server).get(dayPath());
        expect([again.headers.etag, again.body]).toEqual([tag, response.body]);
      });

      // 같은 자료를 20분 뒤에 물으면 107은 열리고 108은 아직 개찰 전이다. 본문이 달라졌으므로 태그도 바뀐다.
      await serve(database, async (server) => {
        const later = await request(server).get(dayPath());
        const rows = new Map((later.body.auctions as AuctionRow[]).map((row) => [row.auctionId, row]));
        expect(rows.get("107")).toMatchObject({ state: "awarded", bidderCount: 2, award: { name: "업체 가" } });
        expect(pointsById(later.body).get("107")).toEqual(["1450,1000", ""]);
        expect(Object.keys(rows.get("108")!).sort()).toEqual(NOTICE_KEYS);
        const mine = await request(server).get(myDayPath());
        expect((mine.body.rows as { auctionId: string }[]).map((row) => row.auctionId)).toEqual(["101", "107"]);
        const days = async (path: string) => (await request(server).get(path)).body.days as { day: string; total: number; awardedCount?: number }[];
        expect((await days(daysPath)).at(-1)).toMatchObject({ day: OPENING_DAY, total: 11, awardedCount: 5 });
        expect((await days(myDaysPath())).at(-1)).toMatchObject({ day: OPENING_DAY, total: 2 });
      }, { now: "2026-09-10T05:10:00Z" });

      await serve(database, async (server) => {
        for (const path of [dayPath(), daysPath, myDayPath(), myDaysPath()]) {
          const refused = await request(server).get(path);
          expect([refused.status, refused.headers["cache-control"]]).toEqual([401, "private, no-store"]);
        }
      }, { sessionAuthenticator: anonymousSessionAuthenticator });
    });
    await openingDayDatabase.expectOwnedContainersCleanedUp();
  }, 300_000);
});
