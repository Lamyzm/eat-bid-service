import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import type { AccountPassHistory, StoredAccountPass } from "../../entitlement/application/account-pass-store";
import { businessStatus, customerName, customerQuery, passSummary } from "./browse-operator-customers";
import type { OperatorCustomerBusinessRow } from "./operator-customer-reader";

const at = (text: string) => Temporal.Instant.from(text);

function pass(overrides: Partial<StoredAccountPass> & Pick<StoredAccountPass, "accountPassId" | "startsAt" | "endsAt">): StoredAccountPass {
  return {
    reason: "payment",
    payerName: null,
    memo: null,
    requestId: null,
    createdAt: overrides.startsAt,
    createdByPrincipalId: 1n,
    canceledAt: null,
    ...overrides,
  };
}

describe("운영 고객 이름·이용권 요약·사업장 상태", () => {
  test("고객 이름은 운영자 이름 → 대표 사업장 상호와 나머지 수 → 이름 없음 차례다", () => {
    expect(customerName({ operatorName: "사용자 B", representativeLabel: "해들푸드", businessCount: 3 }))
      .toEqual({ kind: "operator", text: "사용자 B" });
    expect(customerName({ operatorName: null, representativeLabel: "해들푸드", businessCount: 3 }))
      .toEqual({ kind: "business", label: "해들푸드", otherBusinessCount: 2 });
    expect(customerName({ operatorName: null, representativeLabel: null, businessCount: 0 })).toEqual({ kind: "unnamed" });
  });

  test("검색어는 공백을 걷고, 하이픈을 뺀 숫자 셋 이상이면 사업자번호 앞자리가 된다", () => {
    expect(customerQuery("  ")).toBeNull();
    expect(customerQuery(" 900-00 ")).toEqual({ text: "900-00", businessNumberPrefix: "90000" });
    expect(customerQuery("12")).toEqual({ text: "12", businessNumberPrefix: null });
    expect(customerQuery("해들")).toEqual({ text: "해들", businessNumberPrefix: null });
  });

  test("이용권 요약은 가장 늦은 끝으로 상태를 정하고, 지난번 줄의 달 수와 취소 기한을 낸다", () => {
    const now = at("2026-12-09T01:00:00Z");
    const history: AccountPassHistory = {
      workspaceId: 4n,
      passes: [
        // 12-01 발급 1달, 오늘 이어 붙인 3달(시작 전이라 시작까지 무를 수 있다).
        pass({ accountPassId: 1n, startsAt: at("2026-11-30T15:00:00Z"), endsAt: at("2026-12-31T15:00:00Z"), payerName: "김여우비" }),
        pass({ accountPassId: 2n, startsAt: at("2026-12-31T15:00:00Z"), endsAt: at("2027-03-31T15:00:00Z"), createdAt: now }),
        // 무른 줄은 상태에도 지난번 줄에도 들지 않는다.
        pass({ accountPassId: 3n, startsAt: at("2027-03-31T15:00:00Z"), endsAt: at("2027-04-30T15:00:00Z"), canceledAt: now }),
      ],
      events: [
        { kind: "extended", accountPassId: 2n, occurredAt: now, actorPrincipalId: 1n, reason: "payment", payerName: null, memo: null, previousEndsAt: at("2026-12-31T15:00:00Z"), nextEndsAt: at("2027-03-31T15:00:00Z") },
      ],
    };
    const summary = passSummary(history, now);
    expect(summary.state).toBe("active");
    expect(summary.endsAt?.toString()).toBe("2027-03-31T15:00:00Z");
    expect(summary.lastPass).toEqual({ accountPassId: 2n, months: 3, reason: "payment", payerName: null });
    expect(summary.payerName).toBe("김여우비");
    expect(summary.latestEvent?.cancelableUntil?.toString()).toBe("2026-12-31T15:00:00Z");

    expect(passSummary(history, at("2027-03-26T01:00:00Z")).state).toBe("ending");
    expect(passSummary(history, at("2027-03-31T15:00:00Z")).state).toBe("expired");
    expect(passSummary({ workspaceId: 4n, passes: [], events: [] }, now)).toMatchObject({ state: "none", lastPass: null, latestEvent: null });
  });

  test("사업장 상태는 같은 번호 → 대조 → 이용권 → 학습 여부 차례로 하나다", () => {
    const linked: OperatorCustomerBusinessRow = {
      registeredBusinessId: 1n,
      businessNumber: "1248100998",
      registeredAt: at("2026-12-01T00:00:00Z"),
      supplier: { kind: "linked", supplierPartyId: 8001n, label: "해들푸드" },
      learned: true,
      sameNumberCustomers: [],
      monthBidCount: 3,
    };
    const other = { workspaceId: 1n, operatorName: null, representativeLabel: null, businessCount: 1 };
    expect(businessStatus(linked, "active")).toBe("learned");
    expect(businessStatus({ ...linked, learned: false }, "ending")).toBe("formula");
    expect(businessStatus(linked, "none")).toBe("no-pass");
    expect(businessStatus(linked, "expired")).toBe("expired");
    expect(businessStatus({ ...linked, supplier: { kind: "unobserved" } }, "active")).toBe("unobserved");
    expect(businessStatus({ ...linked, supplier: { kind: "conflict" } }, "active")).toBe("conflict");
    // 같은 번호는 값을 막지 않아 상태가 아니다(#473). 같은 번호여도 값 상태가 그대로 보인다.
    expect(businessStatus({ ...linked, sameNumberCustomers: [other] }, "active")).toBe("learned");
    expect(businessStatus({ ...linked, supplier: { kind: "unobserved" }, sameNumberCustomers: [other] }, "none")).toBe("unobserved");
  });
});
