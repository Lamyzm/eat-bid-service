// docker PostgreSQL이 필요한 통합 테스트다. 하루치 합성 공고(`opening-day.fixture.ts`) 위에 실제 서버를 띄워 개찰 하루 두 operation(#1293)을 부른다.
// 여기서만 확인되는 것은 SQL과 HTTP다 — 공개 전 공고의 값이 자료에 있어도 응답에 안 나가는지, 금액 글이 관측 그대로인지, 장부와 같은 하한·값을 내는지,
// ETag로 다시 받지 않는지.
import { describe, expect, test } from "bun:test";
import request from "supertest";
import { auctionLedgerV1Operations, meV1Operations, myOpeningDayV1Operations, openingDayV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import {
  OPENING_DAY,
  OPENING_DAY_BUSINESS_NUMBER,
  OPENING_DAY_NOW,
  OPENING_DAY_ROUND_BUILD_ID,
  OPENING_DAY_SCORE_BUILD_ID,
  openingDayDatabase,
} from "../../fixtures/opening-day.fixture";
import type { DisposableDatabase } from "../../fixtures/disposable-database.fixture";
import { anonymousSessionAuthenticator, signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";
import { createApp } from "../bootstrap/create-app";
import { intakeOpeningsDayQuery } from "../modules/operations/infrastructure/drizzle/intake-national-sql";
import { openingDayWindow } from "../modules/procurement/opening-day/application/opening-day-window";
import { parseEnvironment } from "../platform/config/environment";
import type { SessionAuthenticator } from "../platform/auth/session-authenticator";

const origin = "http://localhost:3000";
const krw = (amount: string) => ({ amount, currency: "KRW" });
const dayPath = (sido?: string, day = OPENING_DAY) =>
  openingDayV1Operations.getOpeningDay.buildPath({ path: { day }, query: sido === undefined ? {} : { sido } });
const myDayPath = (day = OPENING_DAY) => myOpeningDayV1Operations.getMyOpeningDay.buildPath({ path: { day } });

type AuctionRow = { readonly auctionId: string; readonly state: string } & Readonly<Record<string, unknown>>;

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
  test("명단이 공개된 공고에만 금액을 싣고, 시도 수·ETag·내 값이 같은 하루를 말한다", async () => {
    await openingDayDatabase.withDatabase(async (database) => {
      await serve(database, async (server) => {
        const response = await request(server).get(dayPath());
        expect(response.status).toBe(200);
        const rows = new Map((response.body.auctions as AuctionRow[]).map((row) => [row.auctionId, row]));

        // 격리(109)·취소(110)·KST 하루 바깥(111·112)은 없고, 개찰 예정 시각 순이다. 빈 명단을 받은 113은 유찰이 아니라 명단 대기다.
        expect([...rows].map(([id, row]) => [id, row.state])).toEqual([
          ["101", "awarded"], ["102", "awarded"], ["103", "failed"], ["104", "failed"], ["105", "unknown"], ["106", "roster-pending"],
          ["113", "roster-pending"], ["107", "roster-pending"], ["108", "scheduled"],
        ]);

        // 원천 판정을 그대로 낸다. 하한 이상 최저가(8,960,000원)로 다시 셈하지 않는다. 철회한 업체의 금액은 남고, 금액을 관측하지 못한 줄만 빠진다.
        expect(rows.get("101")).toEqual({
          state: "awarded", auctionId: "101", revisionId: "1101", displayBidNo: "가상-101", title: "합성 공고 101",
          organization: { organizationId: "301", label: "가온중학교" }, itemLabel: "육류", sidoCodeValueId: "11", sigunguCodeValueId: "21",
          scheduledOpeningAt: "2026-09-10T00:00:00Z", baseAmount: krw("10000000.00"), floorRate: { value: "90.000", unit: "percentage-points" },
          plannedAmount: krw("9950000.00"), floor: { rate: { value: "89.5500", unit: "percentage-points" }, amount: krw("8955000.00") },
          bidderCount: 7, submittedAmountDeltas: "8950000,7000,3000,0,52000.5,87999.5", belowFloorCount: 1,
          award: { supplierPartyId: "7004", name: "업체 라", submittedAmount: krw("9012000.50") },
        });
        expect(rows.get("102")).toMatchObject({ bidderCount: 1, submittedAmountDeltas: "9000000", belowFloorCount: 0, award: { name: "업체 나" } });
        expect(rows.get("103")).toMatchObject({ bidderCount: 1, submittedAmountDeltas: "9000000" });
        // 명단 없이 유찰만 안다. 0곳이라고 말하지 않는다.
        expect(rows.get("104")).toMatchObject({ bidderCount: null, submittedAmountDeltas: "", belowFloorCount: null, plannedAmount: null, floor: null });
        expect(rows.get("105")).toMatchObject({ sidoCodeValueId: null, submittedAmountDeltas: "9000000,1000" });

        // 공개 전 두 상태는 자료에 명단과 낙찰이 있어도 칸 자체가 없다.
        for (const id of ["106", "113", "107", "108"]) {
          expect(Object.keys(rows.get(id)!).sort()).toEqual([
            "auctionId", "baseAmount", "displayBidNo", "floorRate", "itemLabel", "organization", "revisionId", "scheduledOpeningAt", "sidoCodeValueId",
            "sigunguCodeValueId", "state", "title",
          ]);
        }

        expect(response.body.bySido).toEqual({
          sidos: [
            { sido: { codeValueId: "11", scheme: "eat:auction-location-sido", code: "01", label: "가온도" }, shapeKeys: [], count: 5 },
            { sido: { codeValueId: "12", scheme: "eat:auction-location-sido", code: "02", label: "나래도" }, shapeKeys: [], count: 3 },
          ],
          unknownRegionCount: 1,
        });
        // 홈의 오늘 전국 개찰 수와 같은 공고를 센다. 두 조회는 모듈이 달라 SQL을 나눠 쓰지 못하므로 수를 맞대어 지킨다.
        const { openedFrom, openedBefore } = openingDayWindow(OPENING_DAY);
        const [home] = await drizzle({ client: database.api }).execute(intakeOpeningsDayQuery({
          buildId: OPENING_DAY_ROUND_BUILD_ID, dayStart: openedFrom, dayEnd: openedBefore, asOf: Temporal.Instant.from(OPENING_DAY_NOW),
        })) as unknown as { total: number; unknown_region_count: number; sidos: { count: number }[] }[];
        expect(home).toMatchObject({ total: rows.size, unknown_region_count: 1 });
        expect(home!.sidos.map((entry) => entry.count)).toEqual([5, 3]);

        expect((response.body.regions as { label: string }[]).map((region) => region.label).sort()).toEqual(["가온도", "가온시", "나래도"]);
        expect(response.body.meta).toMatchObject({ asOf: OPENING_DAY_NOW, lineage: { buildId: OPENING_DAY_ROUND_BUILD_ID.toString() } });

        // 시도를 고르면 줄만 좁아지고 단추의 수는 그대로다.
        const one = await request(server).get(dayPath("12"));
        expect((one.body.auctions as AuctionRow[]).map((row) => row.auctionId)).toEqual(["104", "106", "113"]);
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

        // 내 사업장이 넣은 값이다. 공개 전 공고(107·108)와 격리된 공고(109)는 다시 계산한 값이 있어도 줄이 없다.
        await request(server).post(meV1Operations.initializeCurrentAccount.buildPath({ path: undefined })).set("origin", origin);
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
        expect((own.body.rows as { auctionId: string; businessId: string; submittedAmount: unknown }[])
          .map((row) => [row.auctionId, row.businessId, row.submittedAmount])).toEqual([["101", businessId, krw("8960000.00")]]);

        // 같은 공고의 결과 화면 장부(`include=replay`)와 넣은 값·결과·다시 계산한 값·하한이 같다(ADR 0128 결정 3).
        const ledger = await request(server).get(auctionLedgerV1Operations.getBusinessAuctionLedger.buildPath({
          path: { businessId }, query: { fromMonth: "2026-09", throughMonth: "2026-09", include: ["replay"] },
        }));
        expect(ledger.status).toBe(200);
        const ledgerRow = (ledger.body.rows as AuctionRow[]).find((row) => row.auctionId === "101")!;
        expect(own.body.rows[0]).toMatchObject({ own: ledgerRow.own, replay: ledgerRow.replay });
        expect(rows.get("101")!.floor).toEqual(ledgerRow.floor);
      });

      // 같은 자료를 20분 뒤에 물으면 107은 열리고 108은 아직 개찰 전이다. 본문이 달라졌으므로 태그도 바뀐다.
      await serve(database, async (server) => {
        const later = await request(server).get(dayPath());
        const rows = new Map((later.body.auctions as AuctionRow[]).map((row) => [row.auctionId, row]));
        expect(rows.get("107")).toMatchObject({ state: "awarded", submittedAmountDeltas: "9100000,100000" });
        expect(rows.get("108")).not.toHaveProperty("submittedAmountDeltas");
        const mine = await request(server).get(myDayPath());
        expect((mine.body.rows as { auctionId: string }[]).map((row) => row.auctionId)).toEqual(["101", "107"]);
      }, { now: "2026-09-10T05:10:00Z" });

      await serve(database, async (server) => {
        for (const path of [dayPath(), myDayPath()]) {
          const refused = await request(server).get(path);
          expect([refused.status, refused.headers["cache-control"]]).toEqual([401, "private, no-store"]);
          expect(refused.headers).not.toHaveProperty("etag");
        }
      }, { sessionAuthenticator: anonymousSessionAuthenticator });
    });
    await openingDayDatabase.expectOwnedContainersCleanedUp();
  }, 300_000);
});
