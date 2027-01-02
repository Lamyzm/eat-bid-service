import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { AREA_CODE, OTHER_AREA_CODE, profileOf, seatAccountOf, shopOf, type TicketShop } from "../../../../../../fixtures/ticket-values.fixture";
import { accountsByNotice, membersOf } from "./ticket-group";

const [A, B, C] = [1n, 2n, 3n];
const GANA = "9100000001";
const NARAE = "9100000002";
const DAON = "9100000003";
const POSTED = Temporal.Instant.from("2026-12-04T03:00:00Z");

/** 계정 하나가 번호 하나를 등록한 기록이다. 하루에 하나씩 등록했다. */
const registered = (id: number, workspaceId: bigint, day: number): TicketShop =>
  shopOf(id, { workspaceId, registeredAt: `2026-10-${String(day).padStart(2, "0")}T00:00:00Z` });
const numberOf = (number: string, shops: readonly TicketShop[]) => profileOf(shops.map((shop) => ({ ...shop, number })));

/** A{가나, 나래} → B{나래, 다온} → C{다온} 차례로 등록했다. */
const profiles = [
  numberOf(GANA, [registered(1, A, 1)]),
  numberOf(NARAE, [registered(2, A, 2), registered(3, B, 3)]),
  numberOf(DAON, [registered(4, B, 4), registered(5, C, 5)]),
];
const seated = (...workspaceIds: readonly bigint[]) => workspaceIds.map((workspaceId) => seatAccountOf(workspaceId));

describe("공고가 자리에 열린 계정", () => {
  const accounts = [
    seatAccountOf(A), seatAccountOf(B, { areaCodes: [OTHER_AREA_CODE] }), seatAccountOf(C, { areaCodes: [AREA_CODE, OTHER_AREA_CODE] }),
  ];
  const openAt = (...areaCodes: readonly string[]) => accountsByNotice(new Map([[1n, { areaCodes }]]), accounts).get(1n)!.map((account) => account.workspaceId);

  test("공고의 참가제한지역에 자리 지역이 든 계정만 고른다", () => {
    expect(openAt(AREA_CODE)).toEqual([A, C]);
    expect(openAt(OTHER_AREA_CODE)).toEqual([B, C]);
    expect(openAt(AREA_CODE, OTHER_AREA_CODE)).toEqual([A, B, C]);
    // 도 전체 공고는 그 도의 모든 자리에 열린다. 다른 도의 공고는 아무에게도 열리지 않는다.
    expect(openAt("15000")).toEqual([A, B, C]);
    expect(openAt("14000")).toEqual([]);
  });

  test("참가제한지역 코드가 없는 공고는 어느 자리에도 열리지 않는다", () => {
    expect(openAt()).toEqual([]);
  });

  test("열린 계정이 같은 공고끼리는 같은 목록을 돌려준다", () => {
    const found = accountsByNotice(new Map([[1n, { areaCodes: [AREA_CODE] }], [2n, { areaCodes: [AREA_CODE, "15654"] }], [3n, { areaCodes: [OTHER_AREA_CODE] }]]), accounts);
    expect(found.get(1n)).toBe(found.get(2n)!);
    expect(found.get(1n)).not.toBe(found.get(3n)!);
  });
});

describe("번호를 나눠 받을 사업장", () => {
  test("두 계정에 등록된 번호는 사업장 하나이고, 먼저 등록한 계정의 것이다", () => {
    const members = membersOf(seated(A, B, C), profiles);
    expect(members.map(({ businessNumber, workspaceId, registeredBusinessId, accountIds }) => [businessNumber, workspaceId, registeredBusinessId, accountIds])).toEqual([
      [GANA, A, 21n, [A]], [NARAE, A, 22n, [A, B]], [DAON, B, 24n, [B, C]],
    ]);
  });

  test("이 공고가 자리 밖인 계정은 먼저 등록했어도 세지 않는다", () => {
    const members = membersOf(seated(B, C), profiles);
    expect(members.map(({ businessNumber, workspaceId, accountIds }) => [businessNumber, workspaceId, accountIds])).toEqual([[NARAE, B, [B]], [DAON, B, [B, C]]]);
  });

  test("지금 등록을 뺀 번호는 들지 않고, 뺐다가 다시 등록하면 처음 등록한 시각에 들어온 것이다", () => {
    const base = numberOf(GANA, [registered(1, A, 1), registered(7, A, 9)]);
    const [old, again] = base.registrations;
    expect(membersOf(seated(A), [{ ...base, registrations: [{ ...old!, active: false }] }])).toEqual([]);
    const [member] = membersOf(seated(A), [{ ...base, registrations: [{ ...old!, active: false }, again!] }]);
    expect(member!.registeredBusinessId).toBe(27n);
    expect(member!.enteredAt(POSTED)?.toString()).toBe("2026-10-01T00:00:00Z");
  });

  test("들어온 시각은 등록과 그 계정의 이용권이 함께 있게 된 때다", () => {
    const startsAt = POSTED.add({ hours: 1 });
    const late = seatAccountOf(A, { passes: [{ startsAt, endsAt: Temporal.Instant.from("2027-06-01T00:00:00Z") }] });
    expect(membersOf([late], profiles)[0]!.enteredAt(POSTED)?.toString()).toBe(startsAt.toString());
  });

  test("체험 계정이 고객의 번호를 먼저 등록했어도 그 번호는 고객의 것이다", () => {
    const shared = [numberOf(GANA, [registered(1, B, 1), registered(2, A, 9)])];
    const members = membersOf([seatAccountOf(A), seatAccountOf(B, { trial: true })], shared);
    expect(members.map(({ workspaceId, registeredBusinessId, accountIds }) => [workspaceId, registeredBusinessId, accountIds])).toEqual([[A, 22n, [A, B]]]);
    expect(members[0]!.enteredAt(POSTED)?.toString()).toBe("2026-10-09T00:00:00Z");
  });
});
