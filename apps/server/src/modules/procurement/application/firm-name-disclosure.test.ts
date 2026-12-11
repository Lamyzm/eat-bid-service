import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { DecideFirmNameDisclosure, firmNameStateOf, type FirmNameClosureReader } from "./firm-name-disclosure";

const principal = {
  principalId: 11n,
  workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" },
} as unknown as ResolvedPrincipal;
const snapshot: UnitOfWork = { run: (work) => work({} as never) };
const clock = fixedClock(Temporal.Instant.from("2026-12-11T00:00:00Z"));

function decide(options: {
  readonly operator?: boolean;
  readonly holdsPass?: boolean;
  readonly closed?: readonly bigint[];
  readonly own?: readonly bigint[];
  readonly calls?: string[];
  readonly failClosures?: boolean;
}): DecideFirmNameDisclosure {
  const calls = options.calls ?? [];
  const businesses = {
    list: async () => {
      calls.push("businesses");
      return (options.own ?? []).map((id) => ({ supplier: { kind: "linked", supplierPartyId: id } }) as unknown as RegisteredBusinessRecord);
    },
  } as unknown as RegisteredBusinessReader;
  const closures: FirmNameClosureReader = {
    closedAmong: async (ids) => {
      calls.push(`closures:${ids.join(",")}`);
      if (options.failClosures) throw new Error("연결 끊김");
      return new Set(ids.filter((id) => (options.closed ?? []).includes(id)));
    },
  };
  return new DecideFirmNameDisclosure(
    snapshot,
    { hasActiveGrant: async () => { calls.push("grants"); return options.operator ?? false; } },
    { holdsActivePass: async () => { calls.push("passes"); return options.holdsPass ?? true; } },
    businesses,
    closures,
    clock,
  );
}

describe("업체 이름 공개 규칙(firmNameStateOf)", () => {
  const customer = (holdsPass: boolean, own: readonly bigint[] = []) => ({ kind: "customer", holdsPass, ownParties: new Set(own) }) as const;

  test("운영자는 닫힌 업체도 이름을 본다", () => {
    expect(firmNameStateOf({ kind: "operator" }, new Set([3n]), 3n)).toBe("shown");
  });

  test("자기 업체는 닫혔거나 이용권이 없어도 보인다", () => {
    expect(firmNameStateOf(customer(false, [3n]), new Set([3n]), 3n)).toBe("shown");
  });

  test("닫힌 업체는 이용권이 있어도 가리고, 이용권 없음보다 먼저 닫힘이라 말한다", () => {
    expect(firmNameStateOf(customer(true), new Set([3n]), 3n)).toBe("withheld");
    expect(firmNameStateOf(customer(false), new Set([3n]), 3n)).toBe("withheld");
  });

  test("이용권 없는 계정은 남의 업체 이름을 보지 않는다", () => {
    expect(firmNameStateOf(customer(false), new Set(), 4n)).toBe("no-pass");
    expect(firmNameStateOf(customer(true), new Set(), 4n)).toBe("shown");
  });

  test("업체 참조가 없는 줄은 가릴 대상이 없어 그대로 둔다", () => {
    expect(firmNameStateOf(customer(false), new Set(), null)).toBe("shown");
  });
});

describe("요청자별 이름 공개 판정(DecideFirmNameDisclosure)", () => {
  test("실을 업체가 없으면 권한·이용권·닫힘을 읽지 않는다", async () => {
    const calls: string[] = [];
    const disclosure = await decide({ calls }).forPrincipal(principal, []);
    expect(calls).toEqual([]);
    expect(disclosure.stateOf(null)).toBe("shown");
  });

  test("운영자는 닫힘 기록을 읽지 않고 모두 본다", async () => {
    const calls: string[] = [];
    const disclosure = await decide({ operator: true, closed: [3n], calls }).forPrincipal(principal, [3n]);
    expect(disclosure.stateOf(3n)).toBe("shown");
    expect(calls).toEqual(["grants"]);
  });

  test("이용권이 있고 닫힌 업체가 없으면 등록 사업장을 읽지 않는다", async () => {
    const calls: string[] = [];
    const disclosure = await decide({ calls }).forPrincipal(principal, [3n, 4n, 3n]);
    expect([disclosure.stateOf(3n), disclosure.stateOf(4n)]).toEqual(["shown", "shown"]);
    expect(calls).toEqual(["grants", "passes", "closures:3,4"]);
  });

  test("닫힌 업체가 있으면 자기 업체만 남기고 가린다", async () => {
    const disclosure = await decide({ closed: [3n, 5n], own: [5n] }).forPrincipal(principal, [3n, 4n, 5n]);
    expect([disclosure.stateOf(3n), disclosure.stateOf(4n), disclosure.stateOf(5n)]).toEqual(["withheld", "shown", "shown"]);
  });

  test("이용권 없는 계정은 자기 업체만 보인다", async () => {
    const disclosure = await decide({ holdsPass: false, own: [5n] }).forPrincipal(principal, [4n, 5n]);
    expect([disclosure.stateOf(4n), disclosure.stateOf(5n)]).toEqual(["no-pass", "shown"]);
  });

  test("닫힘을 읽지 못하면 이름을 내보내지 않고 의존성 장애로 닫는다", async () => {
    await decide({ failClosures: true }).forPrincipal(principal, [3n]).then(
      () => { throw new Error("판정이 성공하면 안 된다"); },
      (error: unknown) => expect(error).toBeInstanceOf(ProcurementDependencyUnavailable),
    );
  });

  test("판정을 만들 때 묻지 않은 업체를 물으면 보임으로 답하지 않고 결함으로 드러낸다", async () => {
    const disclosure = await decide({}).forPrincipal(principal, [3n]);
    expect(() => disclosure.stateOf(9n)).toThrow();
    const empty = await decide({}).forPrincipal(principal, []);
    expect(() => empty.stateOf(9n)).toThrow();
  });
});
