// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 API 역할이 목록·맡기 표를 실제로 쓰는 일과 두 사람이 함께 쓸 때의 잠금이다(ADR 0158).
import { describe, expect, test } from "bun:test";
import { operatorFirmCallV1Operations } from "@eatbid/contracts";

import { withAccountDatabase } from "../../../../../fixtures/account.fixture";
import { FirmCallTargetNotFound } from "../application/firm-call-failures";
import { kstDate } from "../../../procurement/domain/kst-day";
import { toCallListResponse } from "../presentation/http/operator-firm-call.presenter";
import { callDesk, failureOf, FOOD, GIMHAE, MEAT, MEATS, QUIET, run, seedFirms, signUp, TRADE } from "../../../../../fixtures/firm-call.fixture";

const wire = operatorFirmCallV1Operations.getOperatorCallList.successResponses[200].schema;

describe("연락할 업체 목록 PostgreSQL 경계", () => {
  test("담은 차례를 지키되 지역과 품목이 같은 업체를 모으고, 그사이 목록이 바뀌었으면 차례를 저장하지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-list-me");
      const desk = callDesk(api, { limit: 4 });
      const add = (supplierPartyId: bigint) => run(desk.list.add({ supplierPartyId, principalId: me.principalId, seatConfirmed: false }));
      const shown = async () => (await run(desk.read.list())).firms.map((firm) => firm.state.supplierPartyId);

      expect(await shown()).toEqual([]);
      for (const firm of [FOOD, TRADE, QUIET, MEATS]) expect(await add(firm)).toEqual({ kind: "added" });
      // 이미 담은 업체를 다시 담아도 자리가 바뀌지 않는다.
      expect(await add(FOOD)).toEqual({ kind: "added" });
      // 예시축산은 마지막에 담았지만 예시푸드와 지역과 품목이 같아 그 뒤에 선다.
      expect(await shown()).toEqual([FOOD, MEATS, TRADE, QUIET]);
      await owner.unsafe("insert into core.supplier_party (supplier_party_id, type) overriding system value values (505, 'company')");
      expect(await add(505n)).toEqual({ kind: "full" });
      expect(await failureOf(desk.list.add({ supplierPartyId: 999n, principalId: me.principalId, seatConfirmed: false }))).toBeInstanceOf(FirmCallTargetNotFound);

      expect(await run(desk.list.order([TRADE, MEATS, FOOD, QUIET]))).toEqual({ kind: "saved" });
      expect(await shown()).toEqual([TRADE, MEATS, FOOD, QUIET]);
      await run(desk.list.remove({ supplierPartyId: QUIET, principalId: me.principalId }));
      for (const stale of [[TRADE, MEATS, FOOD, QUIET], [TRADE, MEATS], [TRADE, MEATS, MEATS]]) {
        expect(await run(desk.list.order(stale))).toEqual({ kind: "list-changed" });
      }
      expect(await shown()).toEqual([TRADE, MEATS, FOOD]);
      // 빈 자리가 생겼으니 다시 담긴다.
      expect(await add(505n)).toEqual({ kind: "added" });

      const response = wire.parse(toCallListResponse(await run(desk.read.list()), me.principalId, false));
      // 목록을 여는 옛 화면은 이 key를 모른다.
      expect(JSON.stringify(response)).not.toMatch(/recommendable/);
      expect(response).toMatchObject({ today: "2027-01-04", me: me.principalId.toString(), period: { fromKst: "2026-01-01", throughKst: "2026-12-31" } });
      expect(response.firms.map((firm) => [firm.supplierPartyId, firm.supplierLabel, firm.listed?.bidCount ?? null])).toEqual([
        ["503", "보기유통", 10], ["502", "예시축산", 20], ["501", "예시푸드", 30], ["505", null, null],
      ]);
      expect(response.areas.map((area) => area.code)).toEqual(["15653", "15714"]);
    });
  }, 120_000);

  test("주로 넣는 지역과 품목에 고객이 있으면 그 고객을 알리고, 보고도 담겠다고 하면 담는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-seat-me");
      const customer = await signUp(api, "call-seat-customer");
      // 체험 계정도 같은 자리에 있다. 고객이 아니므로 알리지 않는다(ADR 0159).
      await owner.unsafe(`insert into app.workspace (name, kind) values ('고객 화면 점검', 'trial')`);
      await owner.unsafe(`insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
        select workspace_id, ${GIMHAE}, ${MEAT}, now(), ${me.principalId} from app.workspace where workspace_id = ${customer.workspaceId} or kind = 'trial'`);
      const desk = callDesk(api);
      const command = { supplierPartyId: FOOD, principalId: me.principalId };

      const taken = { kind: "seat-taken", customers: [{ workspaceId: customer.workspaceId, name: { kind: "unnamed" } }] } as const;
      expect<unknown>(await run(desk.list.add({ ...command, seatConfirmed: false }))).toEqual(taken);
      // 목록을 거치지 않고 바로 전화할 때도 같은 것을 알린다.
      expect<unknown>(await run(desk.calls.start({ ...command, seatConfirmed: false }))).toEqual(taken);
      expect((await run(desk.read.list())).firms).toEqual([]);
      // 다른 지역의 업체에는 알리지 않는다.
      expect(await run(desk.list.add({ ...command, supplierPartyId: TRADE, seatConfirmed: false }))).toEqual({ kind: "added" });
      expect(await run(desk.list.add({ ...command, seatConfirmed: true }))).toEqual({ kind: "added" });
      // 담은 뒤에는 다시 묻지 않고, 목록의 줄에 그 고객이 남는다.
      expect(await run(desk.list.add({ ...command, seatConfirmed: false }))).toEqual({ kind: "added" });
      const firms = (await run(desk.read.list())).firms;
      expect(firms.map((firm) => [firm.state.supplierPartyId, firm.seatCustomers.map((seat) => seat.workspaceId)])).toEqual([
        [TRADE, []], [FOOD, [customer.workspaceId]],
      ]);
    });
  }, 120_000);

  test("다른 사람이 맡은 업체는 넘겨받을 수 있지만, 통화 중인 업체는 넘겨받거나 뺄 수 없다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-hold-me");
      const colleague = await signUp(api, "call-hold-colleague");
      await owner.unsafe(`insert into app.operator_firm_phone (supplier_party_id, phone_number, updated_by_principal_id, updated_at)
        values (${FOOD}, '055-900-0000', ${me.principalId}, '2027-01-01T00:00:00Z')`);
      const desk = callDesk(api);
      const mine = { supplierPartyId: FOOD, principalId: me.principalId };
      const theirs = { supplierPartyId: FOOD, principalId: colleague.principalId };
      const holder = async () => (await run(desk.read.sheet(FOOD))).firm.holder;

      expect(await run(desk.list.hold(mine))).toEqual({ kind: "held" });
      expect(await holder()).toEqual({ principalId: me.principalId, throughOn: "2027-01-07" as never });
      // 사흘이 지나면 풀린다. 그사이 전화한 기록이 있으면 그날부터 다시 센다.
      desk.at("2027-01-08T01:00:00Z");
      expect(await holder()).toBeNull();
      await owner.unsafe(`insert into app.operator_note (supplier_party_id, channel, body, written_by_principal_id, written_at, request_id)
        values (${FOOD}, 'phone', '예시 메모', ${me.principalId}, '2027-01-06T01:00:00Z', gen_random_uuid())`);
      expect(await holder()).toEqual({ principalId: me.principalId, throughOn: "2027-01-09" as never });

      expect(await run(desk.list.hold(theirs))).toEqual({ kind: "held" });
      expect(await holder()).toMatchObject({ principalId: colleague.principalId });
      expect(await run(desk.calls.start({ ...mine, seatConfirmed: false }))).toMatchObject({ kind: "held-by-other", principalId: colleague.principalId });

      const call = await run(desk.calls.start({ ...theirs, seatConfirmed: false }));
      expect(call.kind).toBe("started");
      const onCall = { kind: "on-call", principalId: colleague.principalId } as const;
      expect(await run(desk.list.hold(mine))).toEqual(onCall);
      expect(await run(desk.list.remove(mine))).toEqual(onCall);
      expect(await run(desk.calls.start({ ...mine, seatConfirmed: false }))).toEqual(onCall);
      // 창을 닫고 나가 한 시간이 지난 통화는 막지 않는다.
      desk.at("2027-01-08T02:00:00Z");
      expect(await run(desk.list.hold(mine))).toEqual({ kind: "held" });
      expect(await run(desk.list.remove(mine))).toEqual({ kind: "removed" });
      expect(await holder()).toBeNull();

      await owner.unsafe(`insert into app.sales_decline_change (supplier_party_id, declined, reason, changed_by_principal_id, changed_at)
        values (${FOOD}, true, '예시 사유', ${me.principalId}, now())`);
      for (const refused of [desk.list.add({ ...mine, seatConfirmed: true }), desk.list.hold(mine), desk.calls.start({ ...mine, seatConfirmed: true })]) {
        expect<unknown>(await run(refused as never)).toEqual({ kind: "declined" });
      }
    });
  }, 120_000);

  test("연락한 업체마다 통화와 기록 가운데 가장 늦은 날과 다시 연락할 날을 싣고, 메모만 적은 업체는 뺀다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "call-list-contacted");
      await owner.unsafe(`insert into app.operator_firm_phone (supplier_party_id, phone_number, source, confirmed_on, updated_by_principal_id, updated_at)
        values (${FOOD}, '055-900-0000', 'website', '2027-01-01', ${me.principalId}, '2027-01-01T00:00:00Z')`);
      const desk = callDesk(api);
      const note = (firm: bigint, channel: string, at: string) => owner.unsafe(`insert into app.operator_note
        (supplier_party_id, channel, body, written_by_principal_id, written_at, request_id) values (${firm}, '${channel}', '예시 메모', ${me.principalId}, '${at}', gen_random_uuid())`);
      // 통화 결과를 남긴 날(1월 4일)보다 늦은 문자다. KST로는 1월 7일이다.
      const call = await run(desk.calls.start({ supplierPartyId: FOOD, principalId: me.principalId, seatConfirmed: false }));
      if (call.kind !== "started") throw new Error(call.kind);
      await run(desk.calls.record({ callId: call.callId, principalId: me.principalId, result: "no-answer", difficulties: [], memo: null, nextContactOn: kstDate("2027-01-11") }));
      await note(FOOD, "message", "2027-01-06T16:00:00Z");
      await note(MEATS, "phone", "2027-01-02T01:00:00Z");
      await note(TRADE, "memo", "2027-01-05T01:00:00Z");

      const view = await run(desk.read.list());
      expect(wire.parse(toCallListResponse(view, me.principalId, true)).contactedFirms).toEqual([
        { supplierPartyId: FOOD.toString(), contacted: true, lastContactedOn: "2027-01-07", nextContactOn: "2027-01-11" },
        { supplierPartyId: MEATS.toString(), contacted: true, lastContactedOn: "2027-01-02", nextContactOn: null },
      ]);
      // 연락한 날을 묻지 않은 요청에는 그 key가 없다.
      expect(wire.parse(toCallListResponse(view, me.principalId, false)).contactedFirms).toEqual([
        { supplierPartyId: FOOD.toString(), contacted: true, nextContactOn: "2027-01-11" },
        { supplierPartyId: MEATS.toString(), contacted: true, nextContactOn: null },
      ]);
    });
  }, 120_000);
});
