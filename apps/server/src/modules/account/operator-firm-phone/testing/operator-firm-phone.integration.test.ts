// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 고른 번호가 하나라는 제약, 통화 결과가 칸을 비우는 일, 옛 표의 번호를 옮기는
// 마이그레이션이다(ADR 0160).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { operatorFirmPhoneV1Operations, type OperatorCallResult, type OperatorFirmPhoneSource } from "@eatbid/contracts";

import { withAccountDatabase } from "../../../../../fixtures/account.fixture";
import { callDesk, failureOf, FOOD, MEATS, QUIET, run, seedFirms, signUp, TRADE } from "../../../../../fixtures/firm-call.fixture";
import { phoneEntryOf, type FirmPhoneEntry } from "../../shared/firm-phones/domain/firm-phone";
import { FirmPhoneOwnerNotFound } from "../application/firm-phone-failures";
import type { FirmPhones } from "../application/manage-firm-phones";
import { toCallSheetResponse } from "../../operator-firm-call/presentation/http/operator-firm-call.presenter";
import { toFirmPhonesResponse } from "../presentation/http/operator-firm-phone.presenter";

type Api = Parameters<Parameters<typeof withAccountDatabase>[0]>[0]["api"];
type Kind = OperatorFirmPhoneSource["kind"];

const wire = operatorFirmPhoneV1Operations.getOperatorFirmPhones.successResponses[200].schema;
const sourceOf = (kind: Kind): OperatorFirmPhoneSource => kind === "other" ? { kind, text: "예시 명부" } : { kind };

/** `[출처, 번호나 지운 까닭, 전화에 쓰는 번호]`로 줄인다. */
const brief = ({ entries }: FirmPhones) =>
  entries.map((entry) => entry.state === "saved" ? [entry.source.kind, entry.phoneNumber, entry.chosen] : [entry.source.kind, entry.reason, false]);

function phoneDesk(api: Api, principalId: bigint) {
  const desk = callDesk(api);
  const read = (firm: bigint) => run(desk.phones.read(firm));
  let calls = 0;
  /** 지금 칸을 보고 누른 것으로 부른다. */
  const seenNow = async (firm: bigint, kind: Kind) => phoneEntryOf((await read(firm)).entries, kind)?.updatedAt ?? null;
  return {
    desk,
    read,
    save: async (firm: bigint, kind: Kind, phoneNumber: string, seen?: FirmPhoneEntry["updatedAt"] | null) => run(desk.phones.save({
      supplierPartyId: firm, principalId, phoneNumber, source: sourceOf(kind), seen: seen === undefined ? await seenNow(firm, kind) : seen,
    })),
    choose: async (firm: bigint, source: Kind) => run(desk.phones.choose({ supplierPartyId: firm, source, seen: await seenNow(firm, source) })),
    remove: async (firm: bigint, source: Kind) => run(desk.phones.remove({ supplierPartyId: firm, source, seen: await seenNow(firm, source) })),
    /** 통화를 시작하고 `during`을 한 뒤 결과를 남긴다. 부를 때마다 하루 뒤라 시각이 거꾸로 가지 않는다. */
    call: async (firm: bigint, result: OperatorCallResult, during: () => Promise<unknown> = async () => undefined) => {
      const day = `2027-01-0${5 + calls++}`;
      desk.at(`${day}T01:00:00Z`);
      const started = await run(desk.calls.start({ supplierPartyId: firm, principalId, seatConfirmed: true }));
      if (started.kind !== "started") throw new Error(`통화를 시작하지 못했습니다: ${started.kind}`);
      desk.at(`${day}T01:05:00Z`);
      await during();
      await run(desk.calls.record({ callId: started.callId, principalId, result, difficulties: [], memo: null, nextContactOn: null }));
      desk.at(`${day}T01:30:00Z`);
    },
  };
}

describe("업체 전화번호 PostgreSQL 경계", () => {
  test("처음 적은 번호로 전화하고, 나중에 적은 번호는 고를 때까지 칸에만 남는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "firm-phone-choose");
      const { desk, read, save, choose } = phoneDesk(api, me.principalId);
      expect((await read(FOOD)).entries).toEqual([]);
      await save(FOOD, "kakao-map", "055-900-0002");
      expect(brief(await save(FOOD, "bizno", "055-900-0001"))).toEqual([["bizno", "055-900-0001", false], ["kakao-map", "055-900-0002", true]]);
      const dialled = async () => (await run(desk.read.sheet(FOOD))).firm.state.phone;
      expect(await dialled()).toMatchObject({ phoneNumber: "055-900-0002", source: { kind: "kakao-map" } });

      const chosen = await choose(FOOD, "bizno");
      expect(brief(chosen)).toEqual([["bizno", "055-900-0001", true], ["kakao-map", "055-900-0002", false]]);
      expect(await dialled()).toMatchObject({ phoneNumber: "055-900-0001", source: { kind: "bizno" }, confirmedOn: "2027-01-04" });
      expect(wire.parse(toFirmPhonesResponse(chosen)).phones[0]).toMatchObject({ state: "saved", confirmedOn: "2027-01-04", chosen: true });
      // 전화에 쓰던 칸의 번호를 고치면 새 번호로 전화한다.
      await save(FOOD, "bizno", "055-900-0003");
      expect(await dialled()).toMatchObject({ phoneNumber: "055-900-0003" });
      // 번호가 없는 칸은 고르지 않는다.
      expect(brief(await choose(FOOD, "naver-map"))).toEqual([["bizno", "055-900-0003", true], ["kakao-map", "055-900-0002", false]]);

      expect(await failureOf(desk.phones.read(999_999n))).toBeInstanceOf(FirmPhoneOwnerNotFound);
      expect(await failureOf(desk.phones.choose({ supplierPartyId: 999_999n, source: "bizno", seen: null }))).toBeInstanceOf(FirmPhoneOwnerNotFound);
    });
  }, 120_000);

  test("그사이 다른 운영자가 바꾼 칸은 저장하지도 지우지도 고르지도 않고 지금 칸을 돌려준다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "firm-phone-seen");
      const { desk, save, choose } = phoneDesk(api, me.principalId);
      const first = await save(FOOD, "bizno", "055-900-0001", null);
      await save(FOOD, "website", "055-900-0009");
      const seen = phoneEntryOf(first.entries, "bizno")!.updatedAt;
      desk.at("2027-01-05T01:00:00Z");
      const changed = brief(await save(FOOD, "bizno", "055-900-0002"));

      expect(brief(await save(FOOD, "bizno", "055-900-0003", seen))).toEqual(changed);
      expect(brief(await save(FOOD, "bizno", "055-900-0003", null))).toEqual(changed);
      expect(brief(await run(desk.phones.remove({ supplierPartyId: FOOD, source: "bizno", seen })))).toEqual(changed);
      await choose(FOOD, "website");
      expect(brief(await run(desk.phones.choose({ supplierPartyId: FOOD, source: "bizno", seen })))).toEqual([
        ["bizno", "055-900-0002", false], ["website", "055-900-0009", true],
      ]);
      // 같은 번호를 찾았으면 덮을 것이 없다. 확인한 날만 새로 적고 번호를 적은 시각은 그대로 둔다.
      desk.at("2027-01-06T01:00:00Z");
      const confirmed = phoneEntryOf((await save(FOOD, "bizno", "055-900-0002", seen)).entries, "bizno");
      expect(confirmed).toMatchObject({ phoneNumber: "055-900-0002", confirmedOn: "2027-01-06" });
      expect(confirmed?.updatedAt.toString()).toBe("2027-01-05T01:00:00Z");
    });
  }, 120_000);

  test("두 사람이 같은 때에 다른 번호를 골라도 전화에 쓰는 번호는 하나다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "firm-phone-race");
      const { read, save, choose } = phoneDesk(api, me.principalId);
      for (const [index, kind] of (["bizno", "naver-map", "kakao-map"] as const).entries()) await save(FOOD, kind, `055-900-000${index}`);
      await Promise.all([choose(FOOD, "naver-map"), choose(FOOD, "kakao-map")]);
      expect((await read(FOOD)).entries.filter((entry) => entry.state === "saved" && entry.chosen)).toHaveLength(1);
    });
  }, 120_000);

  test("지운 번호 대신 다른 번호를 고르지 않고, 서버가 넣는 칸만 지웠다는 표시를 남긴다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "firm-phone-remove");
      const { desk, save, choose, remove } = phoneDesk(api, me.principalId);
      await owner.unsafe(`insert into app.operator_firm_phone_source (supplier_party_id, source, phone_number, chosen_at, updated_at)
        values (${FOOD}, 'procurement-registry', '055-900-0001', now(), '2027-01-01T00:00:00Z')`);
      await save(FOOD, "bizno", "055-900-0002");
      expect(brief(await remove(FOOD, "procurement-registry"))).toEqual([["procurement-registry", "removed", false], ["bizno", "055-900-0002", false]]);
      expect((await run(desk.read.sheet(FOOD))).firm.state.phone).toBeNull();
      expect(await run(desk.calls.start({ supplierPartyId: FOOD, principalId: me.principalId, seatConfirmed: true }))).toEqual({ kind: "no-phone" });
      expect(brief(await remove(FOOD, "bizno"))).toEqual([["procurement-registry", "removed", false]]);
      // 지웠다는 표시는 다시 지워지지 않는다.
      expect(brief(await remove(FOOD, "procurement-registry"))).toEqual([["procurement-registry", "removed", false]]);

      await owner.unsafe(`insert into app.operator_firm_phone_source (supplier_party_id, source, phone_number, updated_at)
        values (${MEATS}, 'food-sales-permit', '055-900-0003', '2027-01-01T00:00:00Z')`);
      expect(brief(await choose(MEATS, "food-sales-permit"))).toEqual([["food-sales-permit", "055-900-0003", true]]);
      expect(brief(await remove(MEATS, "food-sales-permit"))).toEqual([["food-sales-permit", "removed", false]]);
    });
  }, 120_000);

  test("전화번호가 있는 업체는 번호가 남은 칸이 하나라도 있는 업체를 한 번씩만 센다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "firm-phone-holders");
      const { desk, save, remove } = phoneDesk(api, me.principalId);
      const holders = async () => [...(await run(desk.phones.holders()))].sort();
      expect(await holders()).toEqual([]);
      await save(FOOD, "bizno", "055-900-0001");
      await save(FOOD, "website", "055-900-0002");
      await save(MEATS, "bizno", "055-900-0003");
      expect(await holders()).toEqual([FOOD, MEATS].sort());
      await remove(MEATS, "bizno");
      // 지웠다는 표시만 남은 칸은 번호가 아니다.
      await owner.unsafe(`insert into app.operator_firm_phone_source (supplier_party_id, source, cleared_reason, updated_at)
        values (${TRADE}, 'procurement-registry', 'removed', '2027-01-01T00:00:00Z')`);
      expect(await holders()).toEqual([FOOD]);
    });
  }, 120_000);

  test("틀린 번호는 전화를 건 칸과 같은 번호를 적은 칸에서 비우고, 통화하는 사이 새로 적은 번호는 남긴다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "firm-phone-wrong");
      const { read, save, choose, call } = phoneDesk(api, me.principalId);
      for (const firm of [FOOD, MEATS, TRADE]) {
        await save(firm, "bizno", "055-900-0001");
        await save(firm, "naver-map", "055-900-0002");
        await save(firm, "kakao-map", "055-900-0001");
      }
      await call(FOOD, "wrong-number");
      expect(brief(await read(FOOD))).toEqual([["bizno", "wrong-number", false], ["naver-map", "055-900-0002", false], ["kakao-map", "wrong-number", false]]);
      // 통화하는 사이 다른 번호를 골랐어도 틀린 것은 전화를 건 번호다.
      await call(MEATS, "wrong-number", () => choose(MEATS, "naver-map"));
      expect(brief(await read(MEATS))).toEqual([["bizno", "wrong-number", false], ["naver-map", "055-900-0002", true], ["kakao-map", "wrong-number", false]]);
      await call(TRADE, "wrong-number", () => save(TRADE, "bizno", "055-900-0003"));
      expect(brief(await read(TRADE))).toEqual([["bizno", "055-900-0003", true], ["naver-map", "055-900-0002", false], ["kakao-map", "055-900-0001", false]]);
      // 비운 칸에 맞는 번호를 찾아 적으면 다시 전화할 수 있다.
      expect(brief(await save(FOOD, "bizno", "055-900-0004"))[0]).toEqual(["bizno", "055-900-0004", true]);
    });
  }, 120_000);

  test("전화를 거절하면 번호를 모두 비우고, 서버가 넣는 칸은 번호가 없었어도 막아 둔다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "firm-phone-refused");
      const { read, save, call } = phoneDesk(api, me.principalId);
      await save(FOOD, "bizno", "055-900-0001");
      await save(FOOD, "other", "055-900-0002");
      await owner.unsafe(`insert into app.operator_firm_phone (supplier_party_id, phone_number, source, updated_by_principal_id, updated_at)
        values (${FOOD}, '055-900-0001', 'naver-map', ${me.principalId}, now())`);
      await call(FOOD, "refused");
      expect(brief(await read(FOOD))).toEqual([
        ["procurement-registry", "refused", false], ["food-sales-permit", "refused", false], ["bizno", "refused", false], ["other", "refused", false],
      ]);
      // 옛 표에 남으면 다음 배포가 거절한 업체의 번호를 다시 옮긴다.
      expect(await owner.unsafe("select 1 from app.operator_firm_phone")).toHaveLength(0);
      // 번호가 어디에도 남지 않는다.
      expect(await owner.unsafe("select 1 from app.operator_firm_phone_source where phone_number is not null")).toHaveLength(0);
    });
  }, 120_000);

  test("옛 표의 번호는 찾은 곳의 칸으로 옮겨져 그대로 전화에 쓰인다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const me = await signUp(api, "firm-phone-moved");
      await owner.unsafe(`insert into app.operator_firm_phone (supplier_party_id, phone_number, source, source_text, confirmed_on, updated_by_principal_id, updated_at)
        values (${FOOD}, '055-900-0001', 'procurement-registry', null, '2027-01-01', ${me.principalId}, '2027-01-01T00:00:00Z'),
               (${MEATS}, '055-900-0002', 'kakao-map', null, '2027-01-02', ${me.principalId}, '2027-01-02T00:00:00Z'),
               (${TRADE}, '055-900-0003', 'other', '예시 명부', null, ${me.principalId}, '2027-01-03T00:00:00Z'),
               (${QUIET}, '055-900-0004', null, null, null, ${me.principalId}, '2027-01-03T00:00:00Z')`);
      const directory = join(import.meta.dir, "../../../../../../../packages/db/drizzle");
      const folder = readdirSync(directory).find((name) => name.endsWith("_operator_firm_phone_sources"));
      const [move, ...rest] = readFileSync(join(directory, folder!, "migration.sql"), "utf8")
        .split("--> statement-breakpoint")
        .filter((statement) => /INSERT INTO "app"\."operator_firm_phone_source"/.test(statement));
      expect(rest).toEqual([]);
      await owner.unsafe(move!);

      const { desk } = phoneDesk(api, me.principalId);
      const moved = async (firm: bigint) => toCallSheetResponse(await run(desk.read.sheet(firm)), me.principalId, { recommendableBids: false }).firm.phone;
      expect(await moved(FOOD)).toMatchObject({ phoneNumber: "055-900-0001", source: { kind: "procurement-registry" }, confirmedOn: "2027-01-01" });
      expect(await moved(MEATS)).toMatchObject({ phoneNumber: "055-900-0002", source: { kind: "kakao-map" }, confirmedOn: "2027-01-02" });
      expect(await moved(TRADE)).toMatchObject({ phoneNumber: "055-900-0003", source: { kind: "other", text: "예시 명부" }, confirmedOn: null });
      // 어디서 찾았는지 모르는 번호는 통화하는 사람에게 출처가 없다고 알린다.
      expect(await moved(QUIET)).toMatchObject({ phoneNumber: "055-900-0004", source: null });
      // 조달청 번호는 서버가 가져온 번호로 본다.
      expect(await owner.unsafe("select source from app.operator_firm_phone_source where saved_by_principal_id is null")).toEqual([{ source: "procurement-registry" }] as never);
    });
  }, 120_000);
});
