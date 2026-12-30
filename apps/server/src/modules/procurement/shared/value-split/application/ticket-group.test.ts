import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { profileOf, shopOf, type TicketShop } from "../../../../../../fixtures/ticket-values.fixture";
import { ticketGroupsOf, withUngrouped, type TicketGroups } from "./ticket-group";

const [A, B, C, D] = [1n, 2n, 3n, 4n];
const GANA = "9100000001";
const NARAE = "9100000002";
const DAON = "9100000003";
const POSTED = Temporal.Instant.from("2026-12-04T03:00:00Z");

/** 계정 하나가 번호 하나를 등록한 기록이다. 하루에 하나씩 등록했다. */
const registered = (id: number, workspaceId: bigint, day: number): TicketShop =>
  shopOf(id, { workspaceId, registeredAt: `2026-10-${String(day).padStart(2, "0")}T00:00:00Z` });
const numberOf = (number: string, shops: readonly TicketShop[], decided: bigint | null = null) =>
  profileOf(shops.map((shop) => ({ ...shop, number })), decided);

/** ADR 0148의 예다. A{가나, 나래} → B{나래, 다온} → C{다온} → D{가나} 차례로 등록했다. */
const profiles = (decidedDaon: bigint | null = null) => [
  numberOf(GANA, [registered(1, A, 1), registered(6, D, 6)]),
  numberOf(NARAE, [registered(2, A, 2), registered(3, B, 3)]),
  numberOf(DAON, [registered(4, B, 4), registered(5, C, 5)], decidedDaon),
];
const membersOf = (groups: TicketGroups) => groups.all.map((group) => [group.workspaceId, group.members.map((member) => member.businessNumber)]);

describe("요청한 번호의 묶음과 사업장", () => {
  test("ADR 0148의 예에서 물은 번호가 든 묶음만 만들고, 묶음마다 자기 사업장만 든다", () => {
    expect(membersOf(ticketGroupsOf(profiles(), [GANA]))).toEqual([[A, [GANA, NARAE]]]);
    expect(membersOf(ticketGroupsOf(profiles(), [NARAE, DAON]))).toEqual([[A, [GANA, NARAE]], [B, [DAON]]]);
    // 운영자가 다온푸드를 A의 묶음으로 옮긴 뒤에는 어느 계정에서 물어도 세 곳이 한 묶음이다.
    expect(membersOf(ticketGroupsOf(profiles(A), [DAON]))).toEqual([[A, [GANA, NARAE, DAON]]]);
  });

  test("줄에 남길 등록은 기준 계정의 것이고, 기준 계정이 등록하지 않은 번호는 가장 먼저 등록한 계정의 것이다", () => {
    const { byNumber, ledgerWorkspaceIds } = ticketGroupsOf(profiles(A), [GANA]);
    const idOf = (number: string) => byNumber.get(number)!.members.find((member) => member.businessNumber === number)!.registeredBusinessId;
    expect([GANA, NARAE, DAON].map(idOf)).toEqual([21n, 22n, 24n]);
    // 켜기 전에 보인 값은 그 번호를 등록한 어느 계정의 장부에나 있을 수 있다.
    expect([...ledgerWorkspaceIds].sort()).toEqual([A, B, C, D]);
  });

  test("뺐다가 다시 등록해도 처음 등록한 시각에 들어온 것이다", () => {
    const first = registered(1, A, 1);
    const base = numberOf(GANA, [first, registered(7, A, 9)]);
    const [old, again] = base.facts.registrations;
    const profile = { ...base, facts: { ...base.facts, registrations: [{ ...old!, active: false }, again!] } };
    const member = ticketGroupsOf([profile], [GANA]).all[0]!.members[0]!;
    expect(member.registeredBusinessId).toBe(27n);
    expect(member.enteredAt(POSTED)?.toString()).toBe("2026-10-01T00:00:00Z");
  });

  test("이용권이 끝난 번호는 운영자가 묶어 두었어도 차례에서 빠지고, 마감 뒤에 물을 때만 묻는 계정에 붙는다", () => {
    const base = numberOf(DAON, [registered(4, B, 4)], A);
    const expired = { ...base, facts: { ...base.facts, registrations: base.facts.registrations.map((entry) => ({ ...entry, accountHasPass: false })) } };
    const found = ticketGroupsOf([profiles()[0]!, expired], [GANA, DAON]);
    expect(membersOf(found)).toEqual([[A, [GANA]]]);
    const asked = [{ businessNumber: GANA, registeredBusinessId: 21n, supplierPartyId: 501n }, { businessNumber: DAON, registeredBusinessId: 24n, supplierPartyId: 504n }];
    expect(membersOf(withUngrouped(found, A, asked))).toEqual([[A, [GANA, DAON]]]);
    expect(membersOf(withUngrouped(found, B, asked))).toEqual([[A, [GANA]], [B, [DAON]]]);
    expect(withUngrouped(found, A, asked.slice(0, 1))).toBe(found);
  });
});
