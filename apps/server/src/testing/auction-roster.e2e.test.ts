import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { auctionV1Operations } from "@eatbid/contracts";
import { canonicalDecimal, fixedClock, krw, observedBidRate, Temporal, type Clock } from "@eatbid/domain";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import { AuctionRosterIntegrityError, type AuctionRosterReader, type AuctionRosterQuery, type AuctionRosterRecord } from "../modules/procurement/application/auction-roster-reader";
import { auctionId } from "../modules/procurement/domain/auction-id";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const environment = parseEnvironment({
  NODE_ENV: "test", PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});
const record: AuctionRosterRecord = {
  auctionId: auctionId(9_007_199_254_740_993n), revisionId: 99n,
  openedAt: Temporal.Instant.from("2026-09-06T16:00:00Z"), latestOpenedAt: Temporal.Instant.from("2026-09-06T16:00:00Z"),
  rows: [{
    submissionId: 9_007_199_254_740_994n, rosterOrdinal: 0,
    supplierPartyId: 3n, sourceSupplierAccountId: 4n, supplierName: "검증 업체",
    amount: krw(canonicalDecimal("1000000000000.01", 2)), effectiveAmount: null,
    bidRate: observedBidRate(canonicalDecimal("100.001", 3)), rank: null, submittedAt: null,
    sourceStatus: { codeValueId: 5n, code: "005", scheme: "eat:bid-status", label: "낙찰실패" },
    withdrawal: null, drawNumbers: ["3", "11"],
  }],
  sourceRosterSize: 2, observedAt: Temporal.Instant.from("2026-09-06T17:18:17.785575Z"),
  provenance: { sourceSystem: "eat", observationId: 6n, normalizedRecordId: 7n, contentSha256: "a".repeat(64) },
  award: null,
};
/** 개찰하고 하루 지난 시각이다. 고정하지 않으면 시험을 돌리는 날에 따라 개찰 전 차단이 달라진다. */
const AFTER_OPENING = fixedClock(Temporal.Instant.from("2026-09-07T16:00:00Z"));
const path = (revisionId?: string) => auctionV1Operations.roster.buildPath({
  path: { auctionId: "9007199254740993" }, query: { revisionId },
});
async function withServer(reader: AuctionRosterReader, run: (server: Server) => Promise<void>, clock: Clock = AFTER_OPENING) {
  const runtime = await createApp({
    environment, logWriter: () => undefined, databaseReadiness: { isReady: () => true },
    auctionRosterReader: reader, clock,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try { await run(server); } finally { await runtime.shutdown(); }
}
describe("회차 참여 명단 HTTP 경계", () => {
  test("revision과 큰 ID·정확한 금액을 보존하고 공고 참여 수와 명단 수를 구분한다", async () => {
    const seen: AuctionRosterQuery[] = [];
    await withServer({ find: async (query) => { seen.push(query); return record; } }, async (server) => {
      const response = await request(server).get(path("99"));
      expect(response.status).toBe(200);
      expect(seen).toEqual([{ auctionId: record.auctionId, revisionId: 99n }]);
      expect(response.body.rows[0]).toMatchObject({
        submissionId: "9007199254740994", sourceCalculatedAmount: { amount: "1000000000000.01", currency: "KRW" },
        submittedAmount: null,
        bidRate: { value: "100.001", unit: "percentage-points" }, rank: null,
      });
      expect(response.body.meta).toMatchObject({ rowCount: 1, sourceRosterSize: 2 });
      expect(response.body.meta.provenance.observationId).toBe("6");
    });
  });
  test("빈 명단을 참여 업체 0명의 확정 사실로 내보내지 않는다", async () => {
    await withServer({ find: async () => ({ ...record, rows: [], sourceRosterSize: null }) }, async (server) => {
      const response = await request(server).get(path());
      expect(response.status).toBe(200);
      expect(response.body.state).toBe("not-observed");
      expect(response.body.rows).toEqual([]);
    });
  });
  test("개찰 예정에서 20분이 지나기 전에는 원천이 보낸 넣은 값·고른 번호가 응답 어디에도 없다", async () => {
    const before = fixedClock(Temporal.Instant.from("2026-09-06T16:19:59Z"));
    await withServer({ find: async () => record }, async (server) => {
      for (const query of ["", "?include=draw", "?revisionId=99&include=draw"]) {
        const response = await request(server).get(`${path()}${query}`);
        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ state: "not-observed", rows: [], award: null, meta: { rowCount: 0, sourceRosterSize: null } });
        expect(JSON.stringify(response.body)).not.toContain("1000000000000.01");
        expect(JSON.stringify(response.body)).not.toContain("검증 업체");
        expect(response.body.draw).toEqual(query === "" ? undefined : { state: "pending" });
      }
    }, before);
  });
  test("추첨을 묻지 않으면 응답의 key가 예전과 같다", async () => {
    await withServer({ find: async () => record }, async (server) => {
      const response = await request(server).get(path());
      expect(Object.keys(response.body).sort()).toEqual(["auctionId", "award", "meta", "revisionId", "rows", "state"]);
      expect(Object.keys(response.body.rows[0])).not.toContain("drawNumbers");
      expect((await request(server).get(`${path()}?include=winner`)).status).toBe(400);
    });
  });
  test("잘못된 revision과 추가 query를 DB 조회 전에 거부한다", async () => {
    let calls = 0;
    await withServer({ find: async () => { calls++; return record; } }, async (server) => {
      for (const query of ["revisionId=0", "revisionId=01", "revisionId=9223372036854775808", "unexpected=1"]) {
        const response = await request(server).get(`${path()}?${query}`);
        expect(response.status).toBe(400);
      }
      expect(calls).toBe(0);
    });
  });
  test("없는 회차·연결 장애·명단 손실을 서로 다른 HTTP 실패로 내보내고 내부 원문은 숨긴다", async () => {
    for (const [reader, expectedStatus] of [
      [{ find: async () => null }, 404],
      [{ find: async () => { throw new Error("private connection failure"); } }, 503],
      [{ find: async () => { throw new AuctionRosterIntegrityError("private missing row"); } }, 500],
    ] as const) {
      await withServer(reader, async (server) => {
        const response = await request(server).get(path());
        expect(response.status).toBe(expectedStatus);
        expect(JSON.stringify(response.body)).not.toContain("private");
      });
    }
  });
});
