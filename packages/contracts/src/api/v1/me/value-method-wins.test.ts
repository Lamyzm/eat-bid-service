import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { myValueMethodWinsQuerySchema, myValueMethodWinsV1Operations } from "./value-method-wins.operations";
import { myValueMethodWinsV1ResponseSchema, VALUE_METHODS } from "./value-method-wins.response";

const methodWins = myValueMethodWinsV1Operations.getMyValueMethodWins;
const parse = (query: unknown) => methodWins.querySchema.safeParse(query);

const won = (amount: string) => ({ amount, currency: "KRW" });
const figures = {
  compared: 3, won: 1, wonAmount: won("900000.00"), replayWon: 2, replayAmount: won("1784340.00"), missed: 2, replayWonMissed: 1, replayAmountMissed: won("892170.00"),
};
const response = {
  fromMonth: "2026-01",
  throughMonth: "2026-12",
  methods: VALUE_METHODS.map((method) => ({ method, figures, months: [{ month: "2026-11", figures }] })),
  basis: { asOf: "2026-12-03T03:00:00Z", calculationVersion: "methods-1+periods-1", roundSummaryBuildId: "601", replayBuild: null },
};

describe("값 방식 집계 operation 계약(#1241)", () => {
  test("공개 registry가 한 번만 갖고 analysis 등급이며 path는 계약이 만든다", () => {
    expect(publicHttpOperationRegistry.filter((operation) => operation.operationId === "getMyValueMethodWins")).toHaveLength(1);
    expect(operationBudgets.getMyValueMethodWins?.tier).toBe("analysis");
    expect(methodWins.buildPath({ path: undefined, query: { missedMethod: "k2", cursor: "8002" } })).toBe("/api/v1/me/value-method-wins?cursor=8002&missedMethod=k2");
  });

  test("구간·사업장·놓친 공고 방식은 opt-in이고 쪽 키는 방식과 함께만 보낸다", () => {
    expect(parse(undefined)).toMatchObject({ success: true, data: {} });
    expect(parse({ businessId: "3", missedMethod: "selected" })).toMatchObject({ success: true, data: { businessId: ["3"], missedMethod: "selected" } });
    const orphan = myValueMethodWinsQuerySchema.safeParse({ cursor: "8002" });
    expect(orphan.success).toBe(false);
    expect(orphan.error?.issues.map((issue) => issue.path.join("."))).toEqual(["cursor"]);
    expect(parse({ missedMethod: "national" }).success).toBe(false);
    // 옛 이름은 받지 않는다 — 방식을 고르는 값처럼 읽히는 이름을 걷었다.
    expect(parse({ missed: "k2" }).success).toBe(false);
    expect(parse({ fromMonth: "2026-12", throughMonth: "2026-01" }).success).toBe(false);
    expect(parse({ throughMonth: "2017-11" }).success).toBe(false);
  });

  test("응답은 방식 넷을 늘 싣고 놓친 공고는 물었을 때만 있으며 방식을 고르는 칸은 없다", () => {
    expect(myValueMethodWinsV1ResponseSchema.parse(response)).toEqual(response);
    expect(myValueMethodWinsV1ResponseSchema.safeParse({ ...response, methods: response.methods.slice(0, 3) }).success).toBe(false);
    expect(myValueMethodWinsV1ResponseSchema.safeParse({ ...response, recommended: "k2" }).success).toBe(false);

    const value = { rate: { value: "89.2170", unit: "percentage-points" }, amount: won("892170.00") };
    const missed = {
      method: "k2",
      total: 1,
      nextCursor: null,
      rows: [{
        auctionId: "8001",
        openedAt: "2026-10-10T05:00:00Z",
        organization: { organizationId: "41", label: "다래초등학교" },
        itemLabel: "육류",
        bidderCount: 9,
        baseAmount: won("1000000.00"),
        floor: value,
        methodValue: value,
        winning: value,
        winner: { supplierPartyId: "9001", name: null },
        mine: [{ businessId: "3", value: null, result: "below-floor" }],
      }],
    };
    expect(myValueMethodWinsV1ResponseSchema.parse({ ...response, missed })).toEqual({ ...response, missed });
    expect(myValueMethodWinsV1ResponseSchema.safeParse({ ...response, missed: { ...missed, rows: [{ ...missed.rows[0], methodValue: null }] } }).success).toBe(false);
  });

  test("사업장마다·해마다 숫자와 놓친 공고의 제목은 include로 고른 요청에만 있고 한 값도 배열로 편다(#1244)", () => {
    expect(parse({ include: "businesses" })).toMatchObject({ success: true, data: { include: ["businesses"] } });
    expect(parse({ include: ["businesses", "years", "title"] }).success).toBe(true);
    expect(parse({ include: "methods" }).success).toBe(false);
    expect(methodWins.buildPath({ path: undefined, query: { include: ["businesses", "years"] } }))
      .toBe("/api/v1/me/value-method-wins?include=businesses&include=years");

    const businesses = [{
      businessId: "3",
      linked: true,
      methods: VALUE_METHODS.map((method) => ({ method, compared: 4, replayWon: method === "k2" ? 2 : 1 })),
    }];
    const years = [{ fromMonth: "2025-12", throughMonth: "2025-12", figures }, { fromMonth: "2026-01", throughMonth: "2026-12", figures }];
    const full = { ...response, businesses, methods: response.methods.map((row) => ({ ...row, years })) };
    expect(myValueMethodWinsV1ResponseSchema.parse(full)).toEqual(full);
    // 사업장 줄도 방식 넷을 늘 싣는다 — 방식 단추를 눌러도 다시 부르지 않게 한다.
    const short = { ...response, businesses: [{ ...businesses[0], methods: businesses[0]!.methods.slice(0, 3) }] };
    expect(myValueMethodWinsV1ResponseSchema.safeParse(short).success).toBe(false);
  });

  test("선정 값이 어느 방식의 값인지는 include로 고른 요청에만 있고 방식 이름에 선정은 없다(#1416)", () => {
    expect(parse({ include: "selected-source" })).toMatchObject({ success: true, data: { include: ["selected-source"] } });
    const selectedSource = { method: null, months: [{ month: "2026-10", method: "v6" }, { month: "2026-11", method: "k2" }] };
    expect(myValueMethodWinsV1ResponseSchema.parse({ ...response, selectedSource })).toEqual({ ...response, selectedSource });
    expect(myValueMethodWinsV1ResponseSchema.safeParse({ ...response, selectedSource: { ...selectedSource, method: "selected" } }).success).toBe(false);
  });
});
