import { describe, expect, test } from "bun:test";

import { accountOf, amountOf, NOW, rowOf, storeOf, type Shop } from "../../../../../../fixtures/account-shops.fixture";
import { AREA_LIST, noticeAccountValues, splitAccountValues, type MemoryValueSplitStore } from "../../../../../../fixtures/account-values.fixture";
import { businessValueFor, businessValueLedgerEntries } from "../../../application/decide-business-value";
import { decisionForBusiness } from "../../../application/decide-learned-pick";
import type { AreaValueList } from "./area-value-lists";
import type { AccountValueAuction, AccountValuePurpose, DecideAccountValuesInput } from "./account-value-request";

const AUCTION = 700n;
/** 계정마다 사업장 하나인 고객 셋과, 사업장 셋인 고객 하나다. 모델 칸이 모두 같아 나누지 않으면 같은 값을 받는다. */
const SOLO: readonly Shop[] = [101n, 201n, 301n].map((id) => ({ id, firm: id + 1000n, cell: 9956 }));
const FAMILY: readonly Shop[] = [401n, 402n, 403n].map((id) => ({ id, firm: id + 1000n, cell: 9956 }));

function inputOf(workspaceId: bigint, shops: readonly Shop[], kind: AccountValuePurpose["kind"], rows: readonly AccountValueAuction[] = [rowOf(AUCTION)]): DecideAccountValuesInput {
  const businessIds = shops.map((shop) => shop.id);
  return {
    workspaceId, asOf: NOW, valued: accountOf(shops, rows.map((row) => row.auction.auctionAttemptId)), rows,
    purpose: kind === "open" || kind === "receive" ? { kind, businessIds } : { kind },
  };
}

async function valuesOf(store: MemoryValueSplitStore, input: DecideAccountValuesInput, list: AreaValueList | Error = AREA_LIST) {
  const values = await noticeAccountValues(store, list).decide(input);
  return input.valued.businesses.map((business) => values.of(input.rows[0]!.auction.auctionAttemptId, business.registeredBusinessId));
}

const receive = (store: MemoryValueSplitStore, workspaceId: bigint, shops: readonly Shop[], rows?: readonly AccountValueAuction[]) =>
  valuesOf(store, inputOf(workspaceId, shops, "receive", rows));

describe("공고 전체로 값 나누기", () => {
  test("조회는 값을 정하지 않고 받기 전 상태만 말한다. 사업장이 하나인 계정도 같다", async () => {
    const store = storeOf(SOLO);
    expect(await valuesOf(store, inputOf(1n, SOLO.slice(0, 1), "list"))).toEqual([{ kind: "not-opened" }]);
    expect(await valuesOf(store, inputOf(1n, SOLO.slice(0, 1), "open"))).toEqual([{ kind: "not-received" }]);
    expect(store.assignments).toHaveLength(0);
    expect(store.calls).toMatchObject({ lock: 0, append: 0 });
    expect(noticeAccountValues(store).hidesValues(1)).toBe(true);
  });

  test("받은 순서대로 서로 다른 값을 받고, 받은 뒤의 조회는 목록과 공고 화면 모두 받은 값을 낸다", async () => {
    const shops = [...SOLO, ...FAMILY];
    const store = storeOf(shops);
    const amounts: string[] = [];
    for (const [index, shop] of SOLO.entries()) amounts.push(...(await receive(store, BigInt(index + 1), [shop])).map(amountOf));
    amounts.push(...(await receive(store, 9n, FAMILY)).map(amountOf));
    expect(new Set(amounts).size).toBe(shops.length);
    expect(store.assignments.map((assignment) => assignment.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
    // 첫 고객은 자기 모델의 값, 그다음부터는 지역 목록의 값이다.
    expect(store.assignments.map((assignment) => assignment.reason)).toEqual(["own", "next", "next", "next", "next", "next"]);
    expect(store.assignments[1]).toMatchObject({ scope: "notice", method: "area-list", cell: 9990, basisPeriod: AREA_LIST.basisPeriod, basisCount: AREA_LIST.noticeCount });
    for (const kind of ["list", "open", "receive"] as const) {
      expect((await valuesOf(store, inputOf(2n, SOLO.slice(1, 2), kind))).map(amountOf)).toEqual<string[]>([amounts[1]!]);
    }
    expect(store.assignments).toHaveLength(shops.length);
  });

  test("목록보다 많은 사업장이 받아도 모두 서로 다른 값을 받는다", async () => {
    const crowd: readonly Shop[] = Array.from({ length: 60 }, (_, index) => ({ id: BigInt(1000 + index), firm: BigInt(5000 + index), cell: 9956 }));
    const store = storeOf(crowd);
    const amounts: string[] = [];
    // 기초금액이 작으면 가까운 칸이 같은 원으로 올라가므로 겹침이 가장 잘 드러난다.
    for (const [index, shop] of crowd.entries()) amounts.push(...(await receive(store, BigInt(index + 1), [shop], [rowOf(AUCTION, "150000")])).map(amountOf));
    expect(amounts).not.toContain("not-computed");
    expect(new Set(amounts).size).toBe(crowd.length);
  });

  test("잠그기 직전에 다른 고객이 같은 값을 먼저 받으면 다음 값을 받는다", async () => {
    const store = storeOf(SOLO);
    const other = storeOf(SOLO);
    await receive(other, 1n, SOLO.slice(0, 1));
    store.beforeLock = () => { store.assignments.push(...other.assignments); };
    const [mine] = await receive(store, 2n, SOLO.slice(1, 2));
    expect(amountOf(mine!)).not.toBe(other.assignments[0]!.amount.amount);
    expect(store.assignments.map((assignment) => [assignment.workspaceId, assignment.sequence])).toEqual([[1n, 1], [2n, 2]]);
  });

  test("같은 사업장이 거의 동시에 두 번 누르면 늦은 요청도 앞 요청이 받은 값을 낸다", async () => {
    const pair = FAMILY.slice(0, 2);
    const store = storeOf(FAMILY);
    const first = storeOf(FAMILY);
    const [before] = await receive(first, 9n, pair.slice(0, 1));
    store.beforeLock = () => { store.assignments.push(...first.assignments); };
    const [again, sibling] = await receive(store, 9n, pair);
    expect(again).toEqual(before!);
    expect(amountOf(sibling!)).toMatch(/^\d+\.\d{2}$/u);
    expect(store.assignments.map((assignment) => assignment.registeredBusinessId)).toEqual(pair.map((shop) => shop.id));
  });

  test("한 계정 안에서만 나누는 설정으로 옮겨도 받은 값은 그대로고, 새로 연 사업장은 다음 순번을 받는다", async () => {
    const store = storeOf([...SOLO, ...FAMILY]);
    await receive(store, 1n, SOLO.slice(0, 1));
    const pair = FAMILY.slice(0, 2);
    const [received] = await receive(store, 9n, pair.slice(0, 1));
    // 이 계정의 배정은 한 줄이지만 순번은 공고 전체에서 센 2다. 줄 수로 다음 순번을 정하면 2가 두 번 쓰인다.
    const values = await splitAccountValues(store).decide({ ...inputOf(9n, pair, "open") });
    expect(amountOf(values.of(AUCTION, pair[0]!.id))).toBe(amountOf(received!));
    expect(amountOf(values.of(AUCTION, pair[1]!.id))).toMatch(/^\d+\.\d{2}$/u);
    expect(store.assignments.map((assignment) => [assignment.workspaceId, assignment.scope, assignment.sequence])).toEqual([[1n, "notice", 1], [9n, "notice", 2], [9n, "account", 3]]);
  });

  test("모델을 다시 계산하거나 고객이 늘어도 이미 준 값은 그대로다", async () => {
    const store = storeOf([...SOLO, ...FAMILY]);
    const [before] = await receive(store, 1n, SOLO.slice(0, 1));
    await receive(store, 9n, FAMILY);
    const recomputed = [{ ...SOLO[0]!, cell: 9871 }];
    const other: AreaValueList = { ...AREA_LIST, cells: [9801, 9811] };
    for (const kind of ["open", "receive"] as const) {
      expect(await valuesOf(store, inputOf(1n, recomputed, kind), other)).toEqual([before!]);
    }
  });

  test("같은 사업자번호를 등록한 두 계정은 같은 값을 받는다", async () => {
    const twin: Shop = { ...SOLO[1]!, number: `90000000${SOLO[0]!.id}` };
    const store = storeOf([SOLO[0]!, twin, SOLO[2]!]);
    const [first] = await receive(store, 1n, [SOLO[0]!]);
    const [second] = await receive(store, 2n, [twin]);
    const [third] = await receive(store, 3n, [SOLO[2]!]);
    expect(amountOf(second!)).toBe(amountOf(first!));
    expect(amountOf(third!)).not.toBe(amountOf(first!));
    expect(store.assignments[1]).toMatchObject({ reason: "shared", workspaceId: 2n, cell: 9956 });
  });

  test("기초금액이 정정되면 받은 배수를 새 금액으로 다시 받고, 그 자리를 다른 고객이 가져가지 못한다", async () => {
    const store = storeOf(SOLO);
    await receive(store, 1n, SOLO.slice(0, 1));
    const corrected = [rowOf(AUCTION, "2000000")];
    expect(await valuesOf(store, inputOf(1n, SOLO.slice(0, 1), "open", corrected))).toEqual([{ kind: "not-received" }]);
    // 정정 뒤 다른 고객이 먼저 누른다. 모델 칸이 같아도 앞 고객이 받은 칸은 피한다.
    await receive(store, 2n, SOLO.slice(1, 2), corrected);
    await receive(store, 1n, SOLO.slice(0, 1), corrected);
    const after = store.assignments.filter((assignment) => assignment.baseAmount.amount === "2000000.00");
    expect(after.map((assignment) => [assignment.workspaceId, assignment.cell, assignment.reason])).toEqual([[2n, 9990, "next"], [1n, 9956, "carried"]]);
    expect(store.assignments[0]).toMatchObject({ cell: 9956, baseAmount: { amount: "1000000.00" } });
  });

  test("정정된 공고에서 같은 사업자번호의 다른 계정이 먼저 받아도 이 계정이 전에 받은 배수가 먼저다", async () => {
    const twin: Shop = { ...SOLO[1]!, number: `90000000${SOLO[0]!.id}` };
    const store = storeOf([SOLO[0]!, twin]);
    // 한 계정 안에서만 나누던 때 두 계정이 서로 다른 배수를 받은 기록이다.
    await receive(store, 1n, [SOLO[0]!]);
    store.assignments.push({ ...store.assignments[0]!, assignmentId: 2n, workspaceId: 2n, registeredBusinessId: twin.id, sequence: 2, cell: 9970, scope: "account" });
    const corrected = [rowOf(AUCTION, "2000000")];
    await receive(store, 1n, [SOLO[0]!], corrected);
    await receive(store, 2n, [twin], corrected);
    expect(store.assignments.slice(2).map((assignment) => [assignment.workspaceId, assignment.cell, assignment.reason])).toEqual([[1n, 9956, "carried"], [2n, 9970, "carried"]]);
  });

  test("전에 받은 배수를 다른 사업장이 쥐고 있으면 같은 사업자번호의 두 계정은 어느 쪽이 먼저 눌러도 같은 값을 받는다", async () => {
    const twin: Shop = { ...SOLO[1]!, number: `90000000${SOLO[0]!.id}` };
    const [other, sibling] = [SOLO[2]!, FAMILY[0]!];
    const corrected = [rowOf(AUCTION, "2000000")];
    // 한 계정 안에서만 나누던 때 받은 기록이다. 첫 묶음은 두 계정과 다른 고객이, 둘째 묶음은 한 계정과 다른 계정의 형제 사업장이 같은 배수를 받았다.
    const histories: readonly (readonly (readonly [bigint, Shop])[])[] = [[[1n, SOLO[0]!], [2n, twin], [3n, other]], [[1n, SOLO[0]!], [2n, sibling]]];
    for (const history of histories) {
      for (const order of [[1n, 2n], [2n, 1n]]) {
        const store = storeOf([SOLO[0]!, twin, other, sibling]);
        await receive(store, 1n, [SOLO[0]!]);
        const recorded = store.assignments.pop()!;
        for (const [index, [workspaceId, shop]] of history.entries()) {
          store.assignments.push({
            ...recorded, assignmentId: BigInt(index + 1), workspaceId, registeredBusinessId: shop.id, businessNumber: shop.number ?? `90000000${shop.id}`, sequence: 1, scope: "account",
          });
        }
        for (const workspaceId of order) await receive(store, workspaceId, [workspaceId === 1n ? SOLO[0]! : twin], corrected);
        expect(store.assignments.slice(history.length).map((assignment) => [assignment.workspaceId, assignment.cell, assignment.reason]))
          .toEqual([[order[0]!, 9990, "next"], [order[1]!, 9990, "shared"]]);
      }
    }
  });

  test("사업장 둘을 세 계정이 나눠 가져도 전에 받은 배수가 비어 있으면 그 배수를 돌려준다", async () => {
    const [firm, family] = [SOLO[0]!, FAMILY[0]!];
    const shopOf = (workspaceId: bigint, shop: Shop): Shop => ({ ...shop, id: workspaceId * 1000n + shop.id, number: `90000000${shop.id}` });
    // 한 계정 안에서만 나누던 때 받은 기록이다: 계정, 사업장, 배수.
    const history = ([[1n, firm, 9970], [1n, family, 10030], [2n, firm, 9956], [2n, family, 10030], [3n, family, 9956]] as const)
      .map(([workspaceId, shop, cell]) => ({ workspaceId, shop: shopOf(workspaceId, shop), cell }));
    const store = storeOf(history.map(({ shop }) => shop));
    await receive(store, 1n, [history[0]!.shop]);
    const recorded = store.assignments.pop()!;
    for (const [index, { workspaceId, shop, cell }] of history.entries()) {
      store.assignments.push({ ...recorded, assignmentId: BigInt(index + 1), workspaceId, registeredBusinessId: shop.id, businessNumber: shop.number!, sequence: 1, scope: "account", cell });
    }
    for (const workspaceId of [1n, 2n, 3n]) {
      await receive(store, workspaceId, history.filter((entry) => entry.workspaceId === workspaceId).map(({ shop }) => shop), [rowOf(AUCTION, "2000000")]);
    }
    expect(store.assignments.slice(history.length).map((assignment) => [assignment.workspaceId, assignment.cell, assignment.reason]))
      .toEqual([[1n, 9970, "carried"], [1n, 10030, "carried"], [2n, 9956, "carried"], [2n, 10030, "shared"], [3n, 10030, "shared"]]);
  });

  test("마감 뒤에는 받은 값을 내고, 받지 않은 사업장에는 원래 받을 값을 낸다", async () => {
    const store = storeOf(SOLO);
    const [received] = await receive(store, 1n, SOLO.slice(0, 1));
    expect(await valuesOf(store, inputOf(1n, SOLO.slice(0, 1), "closed"))).toEqual([received!]);
    const input = inputOf(2n, SOLO.slice(1, 2), "closed");
    const business = input.valued.businesses[0]!;
    expect(await valuesOf(store, input)).toEqual([businessValueFor({ ...input.rows[0]!, business, learned: decisionForBusiness(input.valued, business) })]);
    expect(store.assignments).toHaveLength(1);
  });

  test("켜기 전에 이미 값을 본 공고는 보인 값을 바꾸지 않고 배정하지도 않는다", async () => {
    const store = storeOf(SOLO);
    store.shown.add(AUCTION);
    for (const kind of ["list", "open", "receive"] as const) {
      const [value] = await valuesOf(store, inputOf(1n, SOLO.slice(0, 1), kind));
      expect(value).toMatchObject({ kind: "value", method: "learned", source: { kind: "learned-firm" } });
    }
    expect(store.assignments).toHaveLength(0);
  });

  test("자기 값을 읽지 못한 사업장이 있으면 아무에게도 정하지 않고, 다음에 누르면 받는다", async () => {
    const store = storeOf(FAMILY);
    const unread = [FAMILY[0]!, { ...FAMILY[1]!, unread: true }, FAMILY[2]!];
    expect(await receive(store, 9n, unread)).toEqual(FAMILY.map(() => ({ kind: "not-computed", readFailed: true })));
    expect(store.assignments).toHaveLength(0);
    expect(new Set((await receive(store, 9n, FAMILY)).map(amountOf)).size).toBe(FAMILY.length);
  });

  test("지역 목록을 읽지 못하면 값을 정하지 않는다", async () => {
    const store = storeOf(SOLO);
    expect(await valuesOf(store, inputOf(1n, SOLO.slice(0, 1), "receive"), new Error("끊김"))).toEqual([{ kind: "not-computed", readFailed: true }]);
    expect(store.assignments).toHaveLength(0);
  });

  test("업체로 이어지지 않은 사업장도 값을 받고 화면 장부에는 계정 전체의 전국 값으로 남지 않는다", async () => {
    const unlinked: Shop = { id: 501n, firm: null };
    const store = storeOf([unlinked]);
    const [value] = await receive(store, 5n, [unlinked]);
    expect(value).toMatchObject({ kind: "value", method: "learned", source: { kind: "assigned", received: true, entry: null } });
    const row = rowOf(AUCTION);
    expect(businessValueLedgerEntries(row.auction, row.rule, [value as never])).toEqual([]);
  });

  test("받은 값의 응답 재료에는 순서, 고른 방법, 다른 고객의 흔적이 없다", async () => {
    const store = storeOf(SOLO);
    const [first] = await receive(store, 1n, SOLO.slice(0, 1));
    const [second] = await receive(store, 2n, SOLO.slice(1, 2));
    // 첫 고객은 모델의 값, 둘째는 목록의 값이지만 두 사람이 보는 꼴은 금액과 자기 업체 번호 말고 같다.
    const shapeOf = (value: unknown) => JSON.stringify(value, (key, entry: unknown) =>
      key === "position" || key === "baseRelativeRates" || key === "supplierPartyId" ? "-" : typeof entry === "bigint" ? String(entry) : entry);
    expect(shapeOf(second)).toBe(shapeOf(first));
    const values = await noticeAccountValues(store).decide(inputOf(2n, SOLO.slice(1, 2), "open"));
    expect(values.splitOf(AUCTION, SOLO[1]!.id)).toEqual({ kind: "withheld" });
  });

  test("함께 받는 사업장은 최근에 그 지역·품목에 넣은 곳이 앞 순서다", async () => {
    const store = storeOf(FAMILY);
    store.recent.set(AUCTION, new Set([FAMILY[2]!.firm!]));
    await receive(store, 9n, FAMILY);
    expect(store.assignments[0]).toMatchObject({ registeredBusinessId: FAMILY[2]!.id, sequence: 1, reason: "own" });
    expect(store.recentQueries[0]).toMatchObject({ auctionAttemptIds: [AUCTION] });
  });
});
