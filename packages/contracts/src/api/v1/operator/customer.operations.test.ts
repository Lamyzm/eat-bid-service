import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorCustomerV1Operations } from "./customer.operations";
import {
  operatorCustomerBusinessSchema,
  operatorCustomerListQuerySchema,
  operatorCustomerNameSchema,
  operatorCustomerListCountsSchema,
  renameOperatorCustomerCommandSchema,
} from "./customer.resource";
import { operatorCustomerChangeSchema, operatorNewCustomerSchema } from "./customer-change.resource";

describe("운영자 고객 공개 계약", () => {
  test("목록 조건은 비우면 전체·전체·만료일 순·첫 쪽이고 주소의 쪽 번호 글자를 수로 받는다", () => {
    expect(operatorCustomerListQuerySchema.parse({})).toEqual({ state: "all", changed: "all", sort: "ends", page: 1 });
    expect(operatorCustomerListQuerySchema.parse({ state: "ending", page: "3", q: "해들" }))
      .toEqual({ state: "ending", changed: "all", sort: "ends", page: 3, q: "해들" });
    expect(operatorCustomerListQuerySchema.safeParse({ state: "soon" }).success).toBe(false);
    expect(operatorCustomerListQuerySchema.safeParse({ page: "0" }).success).toBe(false);
    expect(operatorCustomerListQuerySchema.safeParse({ q: "" }).success).toBe(false);
    expect(operatorCustomerListQuerySchema.safeParse({ workspaceId: "1" }).success).toBe(false);
  });

  test("칸 수는 물은 요청에만 싣고, 묻지 않은 응답은 지금 화면이 아는 key만 갖는다", () => {
    expect(operatorCustomerListQuerySchema.parse({ include: "business-slots", state: "over" }))
      .toEqual({ state: "over", changed: "all", sort: "ends", page: 1, include: "business-slots" });
    expect(operatorCustomerListQuerySchema.safeParse({ include: "phone" }).success).toBe(false);
    const counts = { all: 1, new: 0, active: 1, ending: 0, expired: 0, noValue: 0 };
    expect(operatorCustomerListCountsSchema.parse(counts)).toEqual(counts);
    expect(operatorCustomerListCountsSchema.parse({ ...counts, over: 1, unobserved: 2 })).toEqual({ ...counts, over: 1, unobserved: 2 });
  });

  test("맡은 지역은 include=seat-areas로 물을 때만 싣고 지역 없는 고객만 거를 수 있다", () => {
    expect(operatorCustomerListQuerySchema.parse({ include: "seat-areas", state: "no-area" }))
      .toEqual({ state: "no-area", changed: "all", sort: "ends", page: 1, include: "seat-areas" });
    const counts = { all: 1, new: 0, active: 1, ending: 0, expired: 0, noValue: 0, over: 0, unobserved: 0, noArea: 1 };
    expect(operatorCustomerListCountsSchema.parse(counts)).toEqual(counts);
  });

  test("같은 번호를 등록한 고객의 이름은 물었을 때만 고객 한 명 응답에 온다", () => {
    const { querySchema } = operatorCustomerV1Operations.getOperatorCustomer;
    expect(querySchema.parse(undefined)).toEqual({});
    expect(querySchema.parse({ include: "same-number-customers" })).toEqual({ include: "same-number-customers" });
    expect(querySchema.safeParse({ include: "contact-name" }).success).toBe(false);
    const business = {
      registeredBusinessId: "31", businessNumber: "9000000016", registeredAt: "2026-12-08T00:10:00Z", label: "가나푸드", supplierPartyId: "77",
      learned: true, sameNumberWorkspaceIds: ["9"], monthBidCount: 0, status: "learned",
    };
    expect(operatorCustomerBusinessSchema.parse(business)).toEqual(business as never);
    const named = { ...business, sameNumberCustomers: [{ workspaceId: "9", operatorName: "홍길동" }] };
    expect(operatorCustomerBusinessSchema.parse(named)).toEqual(named as never);
  });

  test("고객 이름은 운영자 이름·상호·이름 없음 셋 가운데 하나이고 이름 바꾸기는 null로 지운다", () => {
    expect(operatorCustomerNameSchema.parse({ kind: "business", label: "해들푸드", otherBusinessCount: 2 }).kind).toBe("business");
    expect(operatorCustomerNameSchema.safeParse({ kind: "operator", text: "" }).success).toBe(false);
    expect(renameOperatorCustomerCommandSchema.parse({ name: null })).toEqual({ name: null });
    expect(renameOperatorCustomerCommandSchema.safeParse({ name: "가".repeat(61) }).success).toBe(false);
  });

  test("변경 기록 줄은 종류마다 칸이 정해져 있고 새 고객 판정은 셋 가운데 하나다", () => {
    const base = { occurredAt: "2026-12-10T00:00:00Z", registeredBusinessId: "7", businessNumber: "9000000603" };
    expect(operatorCustomerChangeSchema.parse({ ...base, kind: "business-revoked", revoker: "operator" }).kind).toBe("business-revoked");
    expect(operatorCustomerChangeSchema.safeParse({ ...base, kind: "business-revoked" }).success).toBe(false);
    expect(operatorCustomerChangeSchema.parse({ ...base, kind: "area-changed", addedCodeValueIds: ["3"], removedCodeValueIds: [] }).kind)
      .toBe("area-changed");
    expect(operatorCustomerChangeSchema.safeParse({ kind: "new-customer-dismissed", occurredAt: base.occurredAt, businessNumber: "9000000603" }).success)
      .toBe(false);
    expect(operatorNewCustomerSchema.safeParse({ state: "dismissed" }).success).toBe(false);
    expect(operatorNewCustomerSchema.parse({ state: "none" })).toEqual({ state: "none" });
  });

  test("operation 일곱이 공개 registry에 있고 고객 경로 아래에 산다", () => {
    const ids = publicHttpOperationRegistry.map((operation) => operation.operationId);
    for (const operation of Object.values(operatorCustomerV1Operations)) {
      expect(ids).toContain(operation.operationId);
      expect(operation.route.segments[0]).toBe("customers");
    }
  });

  test("고객 이름은 요청했을 때만 연락받을 번호와 함께 온다", () => {
    const operation = operatorCustomerV1Operations.getOperatorCustomerContactPhone;
    expect(operation.querySchema.parse(undefined)).toEqual({});
    expect(operation.querySchema.parse({ include: "contact-name" })).toEqual({ include: "contact-name" });
    expect(operation.querySchema.safeParse({ include: "everything" }).success).toBe(false);
    const schema = operation.successResponses[200].schema;
    expect(schema.parse({ phoneNumber: "010-1234-5678", contactName: "홍길동" }).contactName).toBe("홍길동");
    expect(schema.parse({ phoneNumber: "010-1234-5678", contactName: null }).contactName).toBeNull();
    expect(schema.safeParse({ phoneNumber: null, contactName: "" }).success).toBe(false);
  });

  test("고객 연락받을 번호 응답은 번호 하나이고 남기지 않았으면 null이다", () => {
    const schema = operatorCustomerV1Operations.getOperatorCustomerContactPhone.successResponses[200].schema;
    expect(schema.parse({ phoneNumber: null })).toEqual({ phoneNumber: null });
    expect(schema.safeParse({ phoneNumber: "010-1234-5678" }).success).toBe(true);
    expect(schema.safeParse({ phoneNumber: "없음" }).success).toBe(false);
    expect(schema.safeParse({ phoneNumber: null, workspaceId: "1" }).success).toBe(false);
  });
});
