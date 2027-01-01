import { describe, expect, test } from "bun:test";
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import { AccountDependencyUnavailable } from "./account-repository";
import {
  OperatorFirmNotFound,
  OperatorFirmSales,
  type OperatorFirmCustomerSource,
  type OperatorFirmSalesRow,
  type OperatorFirmSalesStore,
} from "./operator-firm-sales";

const now = Temporal.Instant.from("2026-12-11T03:00:00Z");
const clock: Clock = { now: () => now };

function row(partial: Partial<OperatorFirmSalesRow> = {}): OperatorFirmSalesRow {
  return {
    supplierPartyId: 900n,
    label: "해들푸드",
    businessNumber: "1248100031",
    region: "김해시",
    declineChanges: [],
    phone: null,
    valueCheckReason: null,
    ...partial,
  };
}

function setup(stored: OperatorFirmSalesRow | null, written = true) {
  const calls: string[] = [];
  const store: OperatorFirmSalesStore = {
    read: async (_id, limit) => {
      calls.push(`read:${limit}`);
      return stored;
    },
    setDecline: async (_id, input) => {
      calls.push(`decline:${input.declined}`);
      return written;
    },
    setPhone: async (_id, phone) => {
      calls.push(`phone:${phone.phoneNumber}:${phone.source?.kind ?? "null"}`);
      return written;
    },
    clearPhone: async () => {
      calls.push("clear");
      return written;
    },
  };
  const customers: OperatorFirmCustomerSource = {
    ourCustomers: async (_id, asOf, limit) => {
      calls.push(`customers:${asOf.toString()}:${limit}`);
      return { customers: [{ workspaceId: 12n, name: { kind: "unnamed" }, standing: "new", endsAt: null }], count: 3 };
    },
  };
  return { sales: new OperatorFirmSales(store, customers, clock), calls };
}

describe("업체 한 곳 운영 판", () => {
  test("판은 업체 사실에 우리 고객과 기준 시각을 붙이고, 이력은 50줄·우리 고객은 20명까지 읽는다", async () => {
    const { sales, calls } = setup(row());
    const view = await Effect.runPromise(sales.read(900n));
    expect(view).toMatchObject({ asOf: now, label: "해들푸드", ourCustomerCount: 3 });
    expect(view.ourCustomers.map((customer) => customer.workspaceId)).toEqual([12n]);
    expect(calls).toEqual(["read:50", `customers:${now.toString()}:20`]);
  });

  test("업체가 없으면 NotFound다", async () => {
    const { sales } = setup(null);
    const failure = await Effect.runPromise(Effect.flip(sales.read(900n)));
    expect(failure).toBeInstanceOf(OperatorFirmNotFound);
  });

  test("쓰기는 쓴 뒤의 판을 다시 읽어 돌려준다", async () => {
    const { sales, calls } = setup(row({ phone: { phoneNumber: "0551234567", updatedAt: now } }));
    const view = await Effect.runPromise(sales.setPhone(900n, { phoneNumber: "0551234567", source: { kind: "kakao-map" } }, 7n));
    expect(view.phone?.phoneNumber).toBe("0551234567");
    expect(calls[0]).toBe("phone:0551234567:kakao-map");
    expect(calls[1]).toBe("read:50");
  });

  test("쓰는 곳에서 업체를 못 찾으면 다시 읽지 않고 NotFound다", async () => {
    const { sales, calls } = setup(row(), false);
    const failure = await Effect.runPromise(Effect.flip(sales.setDecline(900n, { declined: true, reason: "거래처 고정" }, 7n)));
    expect(failure).toBeInstanceOf(OperatorFirmNotFound);
    expect(calls).toEqual(["decline:true"]);
  });

  test("저장소 실패는 의존성 없음이다", async () => {
    const store = { read: async () => { throw new Error("db down"); } } as unknown as OperatorFirmSalesStore;
    const sales = new OperatorFirmSales(store, { ourCustomers: async () => ({ customers: [], count: 0 }) }, clock);
    const failure = await Effect.runPromise(Effect.flip(sales.read(900n)));
    expect(failure).toBeInstanceOf(AccountDependencyUnavailable);
  });
});
