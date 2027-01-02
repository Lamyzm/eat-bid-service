// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 결과 하나가 여러 표를 한 거래로 바꾸는 일과, 두 사람이 같은 업체에 동시에 전화하지
// 않게 하는 잠금이다(ADR 0158).
import { describe, expect, test } from "bun:test";
import { operatorCallDifficultySchema, operatorFirmCallV1Operations, type OperatorCallResult } from "@eatbid/contracts";
import { drizzle } from "drizzle-orm/postgres-js";

import { withAccountDatabase } from "../../../../../fixtures/account.fixture";
import { kstDate } from "../../../procurement/domain/kst-day";
import { DrizzleOperatorTaskReader } from "../../infrastructure/drizzle/drizzle-operator-task-reader";
import type { AccountDatabase } from "../../infrastructure/drizzle/drizzle-account-repository";
import { FirmCallTargetNotFound, FirmCallUnavailable, NextContactNotLater } from "../application/firm-call-failures";
import { DrizzleFirmCallStore } from "../infrastructure/drizzle/drizzle-firm-call-store";
import { toCallSheetResponse } from "../presentation/http/operator-firm-call.presenter";
import { callDesk, CLOSEST_ATTEMPT, failureOf, FOOD, MEATS, QUIET, run, seedFirms, signUp, TRADE } from "../../../../../fixtures/firm-call.fixture";

type Owner = Parameters<Parameters<typeof withAccountDatabase>[0]>[0]["owner"];

const wire = operatorFirmCallV1Operations.getOperatorCallSheet.successResponses[200].schema;
const LATER_DAY = kstDate("2027-01-20");

/** 업체마다 번호를 적어 둔다. 통화를 시작하기 전에 적은 번호다. */
async function givePhones(owner: Owner, principalId: bigint, firms: readonly bigint[]): Promise<void> {
  for (const firm of firms) {
    await owner.unsafe(`insert into app.operator_firm_phone (supplier_party_id, phone_number, source, confirmed_on, updated_by_principal_id, updated_at)
      values (${firm}, '055-900-0000', 'website', '2027-01-01', ${principalId}, '2027-01-01T00:00:00Z')`);
  }
}

const openCalls = async (owner: Owner) => (await owner.unsafe(`select operator_call_id::text as id from app.operator_call where ended_at is null`)).map((row) => row.id);

describe("업체 통화 PostgreSQL 경계", () => {
  test("결과마다 목록, 맡은 사람, 번호, 전화하지 않을 업체 표시가 정해진 대로 바뀐다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-result-me");
      const desk = callDesk(api);
      // [목록에 남음, 내가 맡고 있음, 번호가 남음, 전화하지 않을 업체]
      const expected: Readonly<Record<OperatorCallResult, readonly boolean[]>> = {
        "record-sent": [false, false, true, false],
        later: [true, true, true, false],
        "not-interested": [false, false, true, false],
        "no-answer": [true, true, true, false],
        "wrong-number": [true, true, false, false],
        refused: [false, false, false, true],
      };
      let firm = 600n;
      for (const [result, after] of Object.entries(expected) as [OperatorCallResult, readonly boolean[]][]) {
        firm += 1n;
        await owner.unsafe(`insert into core.supplier_party (supplier_party_id, type) overriding system value values (${firm}, 'company')`);
        await givePhones(owner, me.principalId, [firm]);
        const started = await run(desk.calls.start({ supplierPartyId: firm, principalId: me.principalId, seatConfirmed: false }));
        if (started.kind !== "started") throw new Error(`통화를 시작하지 못했습니다: ${started.kind}`);
        expect(await run(desk.calls.record({
          callId: started.callId, principalId: me.principalId, result, difficulties: [], memo: null,
          nextContactOn: result === "refused" ? null : LATER_DAY,
        }))).toEqual({ kind: "recorded" });
        const { state, holder } = (await run(desk.read.sheet(firm))).firm;
        expect([result, state.inList, holder !== null, state.phone !== null, state.declined]).toEqual([result, ...after]);
        expect(state.nextContactOn).toBe(result === "refused" ? null : LATER_DAY);
        // 메모가 없어도 연락한 것으로 남는다.
        expect(state.lastContact).toMatchObject({ kind: "call", result, principalId: me.principalId });
      }
      expect(await openCalls(owner)).toEqual([]);
      expect(await owner.unsafe("select 1 from app.operator_note")).toHaveLength(0);
      const [decline] = await owner.unsafe("select reason from app.sales_decline_change");
      expect(decline?.reason).toBe("전화 거절");
    });
  }, 120_000);

  test("메모와 다시 연락할 날과 어려워하는 점을 함께 남기고, 통화 재료에서 지난 통화와 가장 가까웠던 공고로 읽는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-sheet-me");
      await owner.unsafe(`insert into app.operator_grant (principal_id, granted_by_principal_id, reason) values (${me.principalId}, ${me.principalId}, '예시 사유')`);
      await givePhones(owner, me.principalId, [FOOD, MEATS]);
      const desk = callDesk(api);
      for (const firm of [FOOD, MEATS]) await run(desk.list.add({ supplierPartyId: firm, principalId: me.principalId, seatConfirmed: false }));

      // 예시축산에 기록을 보냈다. 지역과 품목이 같은 예시푸드의 통화 재료에 나온다.
      const sent = await run(desk.calls.start({ supplierPartyId: MEATS, principalId: me.principalId, seatConfirmed: false }));
      if (sent.kind !== "started") throw new Error(sent.kind);
      await run(desk.calls.record({ callId: sent.callId, principalId: me.principalId, result: "record-sent", difficulties: [], memo: null, nextContactOn: null }));

      const started = await run(desk.calls.start({ supplierPartyId: FOOD, principalId: me.principalId, seatConfirmed: false }));
      if (started.kind !== "started") throw new Error(started.kind);
      desk.at("2027-01-04T01:07:00Z");
      // 고를 수 있는 것을 모두 DB가 받는지도 함께 본다. 두 번 고른 것은 한 번만 남는다.
      const difficulties = [...operatorCallDifficultySchema.options, "time" as const];
      const input = { callId: started.callId, principalId: me.principalId, difficulties, memo: "예시 메모", nextContactOn: LATER_DAY } as const;
      // 오늘이나 지난 날은 약속이 아니다.
      for (const day of ["2027-01-04", "2027-01-03"]) {
        expect(await failureOf(desk.calls.record({ ...input, result: "later", nextContactOn: kstDate(day) }))).toBeInstanceOf(NextContactNotLater);
      }
      expect(await run(desk.calls.record({ ...input, result: "later" }))).toEqual({ kind: "recorded" });
      // 다시 눌러도 처음 남긴 결과가 그대로다. 메모와 날도 한 번만 남는다.
      expect(await run(desk.calls.record({ ...input, result: "refused", nextContactOn: null }))).toEqual({ kind: "already-recorded", result: "later" });
      expect(await owner.unsafe("select 1 from app.operator_note")).toHaveLength(1);
      expect(await owner.unsafe("select 1 from app.operator_follow_up_change")).toHaveLength(1);

      const sheet = wire.parse(toCallSheetResponse(await run(desk.read.sheet(FOOD)), me.principalId, { recommendableBids: true }));
      expect(sheet.place).toEqual({ at: 1, of: 1 });
      expect(sheet.calls).toEqual([{
        callId: started.callId.toString(), principalId: me.principalId.toString(), startedAt: "2027-01-04T01:00:00Z", endedAt: "2027-01-04T01:07:00Z",
        result: "later", difficulties: [...operatorCallDifficultySchema.options], noteId: expect.any(String),
      }]);
      expect(sheet.firm).toMatchObject({
        supplierLabel: "예시푸드", nextContactOn: LATER_DAY, lastContact: { kind: "call", result: "later" }, openCall: null,
        phone: { phoneNumber: "055-900-0000", source: { kind: "website" }, confirmedOn: "2027-01-01" },
        seatRecordFirms: [{ supplierPartyId: MEATS.toString(), supplierLabel: "예시축산", sentOn: "2027-01-04" }],
      });
      // 같은 금액을 넣은 공고, 사이에 다른 업체가 있는 공고, 기간 밖의 공고를 건너뛰고 비율로 가장 가까운 것이다. 15:30Z는 KST로 다음 날이다.
      expect(sheet.closestNextRank).toEqual({
        auctionAttemptId: CLOSEST_ATTEMPT.toString(), openedOn: "2026-11-03", organizationLabel: null, gapAmount: { amount: "1000.00", currency: "KRW" },
      });
      expect(sheet.callers).toEqual([{ principalId: me.principalId.toString(), name: null }]);

      // 추천을 받을 수 있는 공고의 수는 물은 요청에만 싣는다.
      expect(sheet.firm.listed?.recommendableBids).toEqual({ bidCount: 15, unknownFloorBidCount: 0 });
      expect(JSON.stringify(wire.parse(toCallSheetResponse(await run(desk.read.sheet(FOOD)), me.principalId, { recommendableBids: false })))).not.toMatch(/recommendable/);

      // 합계가 없는 업체도 통화 재료를 연다. 없는 업체는 404다.
      expect(await run(desk.read.sheet(QUIET))).toMatchObject({ place: null, closestNextRank: null, calls: [], firm: { listed: null } });
      expect(await failureOf(desk.read.sheet(999n))).toBeInstanceOf(FirmCallTargetNotFound);
      // 할 일의 `마지막 연락`도 메모 없는 통화를 센다.
      const firms = await new DrizzleOperatorTaskReader(drizzle({ client: api }) as unknown as AccountDatabase).describeFirms([MEATS], [], 1);
      expect(firms.get(MEATS)?.lastContact).not.toBeNull();
    });
  }, 120_000);

  test("두 사람이 동시에 시작하면 한 사람만 시작하고, 같은 사람이 창을 둘 열면 같은 통화를 잇는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-race-me");
      const colleague = await signUp(api, "call-race-colleague");
      await givePhones(owner, me.principalId, [FOOD, TRADE]);
      const desk = callDesk(api);
      const start = (supplierPartyId: bigint, principalId: bigint) => run(desk.calls.start({ supplierPartyId, principalId, seatConfirmed: false }));

      const both = await Promise.all([start(FOOD, me.principalId), start(FOOD, colleague.principalId)]);
      expect(both.map((outcome) => outcome.kind).sort()).toEqual(["on-call", "started"]);
      const winner = both[0]?.kind === "started" ? me.principalId : colleague.principalId;
      const loser = winner === me.principalId ? colleague.principalId : me.principalId;
      const call = both.find((outcome) => outcome.kind === "started");
      if (call?.kind !== "started") throw new Error("시작한 통화가 없습니다.");
      expect(both.find((outcome) => outcome.kind === "on-call")).toEqual({ kind: "on-call", principalId: winner });

      expect(await Promise.all([start(FOOD, winner), start(FOOD, winner)])).toEqual([call, call]);
      // 잠금을 거치지 않은 쓰기도 열린 통화를 둘 만들지 못한다.
      const second = await api.unsafe(`insert into app.operator_call (supplier_party_id, principal_id, started_at) values (${FOOD}, ${loser}, now())`)
        .then(() => "inserted", () => "rejected");
      expect(second).toBe("rejected");

      // 내가 시작하지 않은 통화는 끝내거나 나갈 수 없다.
      expect(await failureOf(desk.calls.leave({ callId: call.callId, principalId: loser }))).toBeInstanceOf(FirmCallTargetNotFound);
      expect(await failureOf(desk.calls.record({ callId: call.callId, principalId: loser, result: "later", difficulties: [], memo: null, nextContactOn: null })))
        .toBeInstanceOf(FirmCallTargetNotFound);

      // 다른 업체에 전화하면 앞 통화는 결과 없이 닫힌다. 결과 없는 통화는 마지막 연락이 아니다.
      const next = await start(TRADE, winner);
      expect(next.kind).toBe("started");
      expect(await openCalls(owner)).toEqual([next.kind === "started" ? next.callId.toString() : ""]);
      const left = await run(desk.read.sheet(FOOD));
      expect(left.calls.map((ended) => ended.result)).toEqual([null]);
      expect(left.firm.state.lastContact).toBeNull();
      // 닫힌 뒤에도 결과는 남길 수 있다. 창 둘 가운데 하나에서 끝낸 통화가 사라지지 않는다.
      expect(await run(desk.calls.record({ callId: call.callId, principalId: winner, result: "no-answer", difficulties: [], memo: null, nextContactOn: null })))
        .toEqual({ kind: "recorded" });

      // 한 시간이 지난 통화는 다른 사람이 맡기를 넘겨받아 새로 시작할 수 있다.
      desk.at("2027-01-04T02:00:00Z");
      expect((await start(TRADE, loser)).kind).toBe("held-by-other");
      await run(desk.list.hold({ supplierPartyId: TRADE, principalId: loser }));
      const taken = await start(TRADE, loser);
      expect(taken.kind).toBe("started");
      await run(desk.calls.leave({ callId: taken.kind === "started" ? taken.callId : 0n, principalId: loser }));
      expect(await openCalls(owner)).toEqual([]);
    });
  }, 120_000);

  test("번호가 없으면 시작하지 않고, 통화하는 사이 고친 번호는 지우지 않으며, 그사이 거절한 업체에는 날을 잡지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-phone-me");
      const desk = callDesk(api);
      const start = async (supplierPartyId: bigint) => {
        const outcome = await run(desk.calls.start({ supplierPartyId, principalId: me.principalId, seatConfirmed: false }));
        return outcome.kind === "started" ? outcome.callId : outcome.kind;
      };
      expect(await start(FOOD)).toBe("no-phone");
      expect((await run(desk.read.list())).firms).toEqual([]);
      await givePhones(owner, me.principalId, [FOOD, TRADE]);

      const wrong = await start(FOOD);
      await owner.unsafe(`update app.operator_firm_phone set phone_number = '055-900-0001', updated_at = '2027-01-04T01:02:00Z' where supplier_party_id = ${FOOD}`);
      desk.at("2027-01-04T01:03:00Z");
      const record = { principalId: me.principalId, difficulties: [], memo: null, nextContactOn: null } as const;
      await run(desk.calls.record({ ...record, callId: wrong as bigint, result: "wrong-number" }));
      expect((await run(desk.read.sheet(FOOD))).firm.state.phone?.phoneNumber).toBe("055-900-0001");

      const declined = await start(TRADE);
      await owner.unsafe(`insert into app.sales_decline_change (supplier_party_id, declined, reason, changed_by_principal_id, changed_at)
        values (${TRADE}, true, '예시 사유', ${me.principalId}, now())`);
      expect(await run(desk.calls.record({ ...record, callId: declined as bigint, result: "later", nextContactOn: LATER_DAY }))).toEqual({ kind: "declined" });
      expect((await run(desk.read.sheet(TRADE))).calls).toEqual([]);
      expect(await run(desk.calls.record({ ...record, callId: declined as bigint, result: "later" }))).toEqual({ kind: "recorded" });
    });
  }, 120_000);

  test("늦게 남긴 결과는 그사이 다른 운영자가 맡은 업체의 날, 맡은 사람, 목록을 바꾸지 않고, 거절만 모두에게 미친다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-late-me");
      const colleague = await signUp(api, "call-late-colleague");
      await givePhones(owner, me.principalId, [FOOD, TRADE, MEATS]);
      const desk = callDesk(api);
      const start = async (supplierPartyId: bigint, principalId: bigint) => {
        const outcome = await run(desk.calls.start({ supplierPartyId, principalId, seatConfirmed: true }));
        if (outcome.kind !== "started") throw new Error(outcome.kind);
        return outcome.callId;
      };
      const record = (callId: bigint, principalId: bigint, result: OperatorCallResult, nextContactOn: typeof LATER_DAY | null = null) =>
        run(desk.calls.record({ callId, principalId, result, difficulties: [], memo: null, nextContactOn }));
      const stateOf = async (firm: bigint) => (await run(desk.read.sheet(firm))).firm;

      const mine = [];
      for (const firm of [FOOD, TRADE, MEATS]) mine.push(await start(firm, me.principalId));
      const [onFood = 0n, onTrade = 0n, onMeats = 0n] = mine;
      // 한 시간이 지나 동료가 넘겨받아 통화하고 날을 잡았다.
      desk.at("2027-01-04T03:00:00Z");
      for (const firm of [FOOD, TRADE]) {
        await run(desk.list.hold({ supplierPartyId: firm, principalId: colleague.principalId }));
        await record(await start(firm, colleague.principalId), colleague.principalId, "later", LATER_DAY);
      }
      desk.at("2027-01-06T01:00:00Z");
      await record(onFood, me.principalId, "not-interested");
      const food = await stateOf(FOOD);
      expect(food).toMatchObject({ holder: { principalId: colleague.principalId }, state: { inList: true, nextContactOn: LATER_DAY } });
      // 마지막 연락은 늦게 남긴 결과가 아니라 나중에 건 전화다.
      expect(food.state.lastContact).toMatchObject({ result: "later", principalId: colleague.principalId });
      await record(onTrade, me.principalId, "refused");
      expect(await stateOf(TRADE)).toMatchObject({ holder: null, state: { inList: false, declined: true, phone: null, nextContactOn: null } });

      // 아무도 이어받지 않았으면 늦게 남겨도 그대로 반영한다. 연락한 날은 전화한 날이다.
      await record(onMeats, me.principalId, "not-interested");
      const meats = await stateOf(MEATS);
      expect(meats).toMatchObject({ holder: null, state: { inList: false } });
      expect(meats.state.lastContact?.at.toString()).toBe("2027-01-04T01:00:00Z");
    });
  }, 120_000);

  test("목록이 가득 차 시작하지 못하면 하던 통화를 닫지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-full-me");
      await givePhones(owner, me.principalId, [FOOD, TRADE]);
      const desk = callDesk(api, { limit: 1 });
      const start = (supplierPartyId: bigint) => run(desk.calls.start({ supplierPartyId, principalId: me.principalId, seatConfirmed: false }));
      const first = await start(FOOD);
      if (first.kind !== "started") throw new Error(first.kind);
      expect(await start(TRADE)).toEqual({ kind: "full" });
      expect(await openCalls(owner)).toEqual([first.callId.toString()]);
    });
  }, 120_000);

  test("결과를 쓰다가 실패하면 메모도 결과도 남지 않아 다시 누를 수 있다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-atomic-me");
      await givePhones(owner, me.principalId, [FOOD]);
      const desk = callDesk(api);
      const started = await run(desk.calls.start({ supplierPartyId: FOOD, principalId: me.principalId, seatConfirmed: false }));
      if (started.kind !== "started") throw new Error(started.kind);
      class FailsAtPhone extends DrizzleFirmCallStore {
        override clearPhone(): Promise<void> {
          return Promise.reject(new Error("예시 장애"));
        }
      }
      const failing = callDesk(api, { store: () => new FailsAtPhone() });
      const input = { callId: started.callId, principalId: me.principalId, result: "refused", difficulties: ["time"], memo: "예시 메모", nextContactOn: null } as const;
      expect(await failureOf(failing.calls.record(input))).toBeInstanceOf(FirmCallUnavailable);
      expect(await owner.unsafe("select 1 from app.operator_note")).toHaveLength(0);
      expect(await owner.unsafe("select 1 from app.sales_decline_change")).toHaveLength(0);
      expect(await openCalls(owner)).toEqual([started.callId.toString()]);
      expect((await run(desk.read.list())).firms.map((firm) => firm.state.supplierPartyId)).toEqual([FOOD]);

      expect(await run(desk.calls.record(input))).toEqual({ kind: "recorded" });
      expect((await run(desk.read.list())).firms).toEqual([]);
    });
  }, 120_000);
});
