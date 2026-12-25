import { describe, expect, test } from "bun:test";
import { operatorAreaCustomersSchema, operatorCustomerAreaCountsSchema } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { area } from "../../../../../fixtures/get-my-bid-board.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { toOperatorAreaCustomersResponse, toOperatorCustomerAreaCountsResponse } from "../presentation/http/operator-area-customer.presenter";
import type { AreaBusinessRecord, AreaCustomerReader } from "./area-customer-reader";
import { AreaCustomerNotFound, CountAreaCustomers } from "./count-area-customers";

type Asked = Parameters<AreaCustomerReader["read"]>[1];

const NOW = Temporal.Instant.from("2026-12-25T04:00:00Z");
const GIMHAE = area(15_653n, "경남/김해시");
const CHANGWON = area(15_714n, "경남/창원시");
const POHANG = area(14_111n, "경북/포항시");
/** 활성 build가 없는 응답이다. */
const NO_BUILD = { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null };
const NUMBERS = { one: "9000000016", two: "9000000020", three: "9000000035" } as const;

const business = (
  registeredBusinessId: bigint,
  workspaceId: bigint,
  businessNumber: string,
  facts: Partial<Pick<AreaBusinessRecord, "label" | "noticeCount" | "topBidAreas" | "chosenAreas">> = {},
): AreaBusinessRecord => ({
  registeredBusinessId, workspaceId, businessNumber, label: null, noticeCount: 0, topBidAreas: [], chosenAreas: [], ...facts,
});

function subject(input: {
  readonly businesses: readonly AreaBusinessRecord[] | Error;
  readonly active: readonly bigint[];
  readonly accounts?: readonly bigint[];
  readonly decided?: readonly { readonly area: typeof GIMHAE; readonly capacity: number }[];
  readonly asked?: Asked[];
}) {
  const accounts = input.accounts ?? input.active;
  return new CountAreaCustomers(
    createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) }),
    {
      read: async (_snapshot, asked) => {
        input.asked?.push(asked);
        if (input.businesses instanceof Error) throw input.businesses;
        return {
          businesses: input.businesses.filter((row) => asked.workspaceIds.includes(row.workspaceId)),
          firmRoundLineage: null,
          eligibilityRoundLineage: null,
        };
      },
    },
    { decided: async () => input.decided ?? [] },
    {
      describeCustomers: async (ids) => new Map(ids.filter((id) => accounts.includes(id)).map((id) => [
        id, { name: { kind: "operator" as const, text: `고객 ${id}` }, lastContact: null },
      ])),
    },
    { standing: async () => ({ active: input.active, recentlyEnded: [], endsAt: new Map() }) },
    fixedClock(NOW),
  );
}

const run = new EffectRunner();
const list = async (target: CountAreaCustomers) =>
  operatorAreaCustomersSchema.parse(toOperatorAreaCustomersResponse(await run.run(target.list())));
const forCustomer = async (target: CountAreaCustomers, workspaceId: bigint) =>
  operatorCustomerAreaCountsSchema.parse(toOperatorCustomerAreaCountsResponse(await run.run(target.forCustomer(workspaceId))));
const brief = (wire: Awaited<ReturnType<typeof list>>) =>
  wire.areas.map((row) => [row.eligibilityArea.code, row.customerBusinessCount, row.capacity, row.businesses.map((item) => item.registeredBusinessId)]);

describe("지역별 고객 사업장 세기(listOperatorAreaCustomers, #1435)", () => {
  test("지난 투찰이 고른 지역보다 먼저이고, 가장 많이 넣은 지역이 여럿이면 모두에 세며, 둘 다 없으면 어느 지역에도 세지 않는다", async () => {
    const wire = await list(subject({
      active: [4n, 5n],
      businesses: [
        business(41n, 4n, NUMBERS.one, { label: "가나푸드", noticeCount: 30, topBidAreas: [{ area: GIMHAE, noticeCount: 20 }], chosenAreas: [POHANG] }),
        business(42n, 4n, NUMBERS.two, { noticeCount: 4, topBidAreas: [{ area: POHANG, noticeCount: 2 }, { area: CHANGWON, noticeCount: 2 }] }),
        business(51n, 5n, NUMBERS.three, { noticeCount: 3, chosenAreas: [GIMHAE] }),
        business(52n, 5n, "9000000108", { noticeCount: 1 }),
      ],
    }));
    // 코드 순이고 정하지 않은 지역의 받을 수는 기본값이다.
    expect(brief(wire)).toEqual([["14111", 1, 5, ["42"]], ["15653", 2, 5, ["41", "51"]], ["15714", 1, 5, ["42"]]]);
    expect(wire.areas[1]!.businesses[0]).toEqual({
      customer: { workspaceId: "4", name: { kind: "operator", text: "고객 4" } },
      registeredBusinessId: "41", businessNumber: NUMBERS.one, label: "가나푸드", source: "most-bid", noticeCount: 30, areaNoticeCount: 20,
    });
    expect(wire.areas[1]!.businesses[1]).toMatchObject({ source: "operator", noticeCount: 3, areaNoticeCount: null });
    expect(wire.unknownAreaBusinesses.map((item) => [item.registeredBusinessId, item.source, item.noticeCount])).toEqual([["52", "unknown", 1]]);
    expect(wire.meta).toEqual({
      asOf: "2026-12-25T04:00:00Z", window: { fromMonth: "2026-01", throughMonth: "2026-12" },
      calculationVersion: "area-customers-1", firmRoundBuild: NO_BUILD, eligibilityRoundBuild: NO_BUILD,
    });
  });

  test("두 고객이 같은 사업자번호를 등록하면 줄은 둘이지만 한 곳으로 센다", async () => {
    const same = { noticeCount: 9, topBidAreas: [{ area: GIMHAE, noticeCount: 9 }] };
    const wire = await list(subject({
      active: [4n, 5n], businesses: [business(41n, 4n, NUMBERS.one, same), business(51n, 5n, NUMBERS.one, same)],
    }));
    expect(brief(wire)).toEqual([["15653", 1, 5, ["41", "51"]]]);
  });

  test("받을 수를 정한 지역은 고객 사업장이 없어도 싣고, 받을 수를 넘은 지역도 그대로 싣는다", async () => {
    const wire = await list(subject({
      active: [4n],
      decided: [{ area: GIMHAE, capacity: 1 }, { area: POHANG, capacity: 8 }],
      businesses: [
        business(41n, 4n, NUMBERS.one, { chosenAreas: [GIMHAE] }),
        business(42n, 4n, NUMBERS.two, { chosenAreas: [GIMHAE] }),
      ],
    }));
    expect(brief(wire)).toEqual([["14111", 0, 8, []], ["15653", 2, 1, ["41", "42"]]]);
  });

  test("이용 중인 고객만 묻고, 창은 이번 KST 달을 포함한 열두 달의 처음부터 지금까지다", async () => {
    const asked: Asked[] = [];
    await list(subject({ active: [4n, 5n], accounts: [4n, 5n, 6n], businesses: [], asked }));
    expect(asked).toEqual([{ workspaceIds: [4n, 5n], openedFrom: Temporal.Instant.from("2025-12-31T15:00:00Z"), openedBefore: NOW }]);
  });
});

describe("고객 한 명의 지역별 수(getOperatorCustomerAreaCounts, #1435)", () => {
  test("아직 켜지 않은 고객도 지역마다 이용 중인 고객 수를 받고, 자기 사업장은 그 수에 넣지 않는다", async () => {
    const target = subject({
      active: [4n], accounts: [4n, 6n],
      decided: [{ area: GIMHAE, capacity: 2 }],
      businesses: [
        business(41n, 4n, NUMBERS.one, { chosenAreas: [GIMHAE] }),
        business(61n, 6n, NUMBERS.two, { noticeCount: 12, topBidAreas: [{ area: GIMHAE, noticeCount: 10 }] }),
        business(62n, 6n, NUMBERS.three, { chosenAreas: [POHANG] }),
        business(63n, 6n, "9000000108"),
      ],
    });
    const wire = await forCustomer(target, 6n);
    expect(wire.businesses.map((row) => [row.registeredBusinessId, row.source, row.noticeCount, row.areas.map((entry) =>
      [entry.eligibilityArea.code, entry.noticeCount, entry.customerBusinessCount, entry.capacity])])).toEqual([
      ["61", "most-bid", 12, [["15653", 10, 1, 2]]],
      ["62", "operator", 0, [["14111", null, 0, 5]]],
      ["63", "unknown", 0, []],
    ]);
    expect(wire.businesses[0]!.areas[0]!.countsThisBusiness).toBe(false);
    // 이용 중인 고객은 자기 사업장도 센다.
    expect((await forCustomer(target, 4n)).businesses[0]!.areas[0]).toMatchObject({ customerBusinessCount: 1, countsThisBusiness: true });
  });

  test("켜지 않은 고객의 번호를 이용 중인 다른 고객이 등록했으면 그 수에 이미 들었다고 말한다", async () => {
    const same = { noticeCount: 9, topBidAreas: [{ area: GIMHAE, noticeCount: 9 }] };
    const wire = await forCustomer(subject({
      active: [4n], accounts: [4n, 6n],
      decided: [{ area: GIMHAE, capacity: 1 }],
      businesses: [business(41n, 4n, NUMBERS.one, same), business(61n, 6n, NUMBERS.one, same), business(62n, 6n, NUMBERS.two, same)],
    }), 6n);
    expect(wire.businesses.map((row) => row.areas.map((entry) => [entry.customerBusinessCount, entry.capacity, entry.countsThisBusiness])))
      .toEqual([[[1, 1, true]], [[1, 1, false]]]);
  });

  test("없는 고객은 사실을 읽기 전에 없다고 말하고, 저장소가 응답하지 못하면 의존성 실패로 닫는다", async () => {
    const asked: Asked[] = [];
    const failure = async (work: Promise<unknown>) => work.then(() => null, (error: unknown) => error);
    expect(await failure(forCustomer(subject({ active: [4n], businesses: [], asked }), 9n))).toBeInstanceOf(AreaCustomerNotFound);
    expect(asked).toEqual([]);
    const broken = subject({ active: [4n], businesses: new Error("connection reset") });
    expect(await failure(list(broken))).toBeInstanceOf(ProcurementDependencyUnavailable);
    expect(await failure(forCustomer(broken, 4n))).toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});
