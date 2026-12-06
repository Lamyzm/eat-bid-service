import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { AdministerLearnedPickSwitch, LearnedPickWorkspaceNotFound } from "./administer-learned-pick-switch";
import { ProcurementDependencyUnavailable } from "./failures";
import type { LearnedPickSwitchListRecord, LearnedPickSwitchStore } from "./learned-pick-switch-store";

const CHEONGSOL = 1946n;
const OTTOGI = 101n;
const now = Temporal.Instant.from("2026-12-06T01:00:00Z");

const linked = (supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId: supplierPartyId,
  businessNumber: "1234567890",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

interface Row {
  workspaceId: bigint;
  supplierPartyId: bigint;
  enabledAt: Temporal.Instant;
  enabledByPrincipalId: bigint;
  disabledAt: Temporal.Instant | null;
  disabledByPrincipalId: bigint | null;
}

/** 표 하나를 흉내 낸 저장소다. 워크스페이스마다 켜진 줄 하나는 부분 unique처럼 쓰기에서 막는다. */
function memoryStore(rows: Row[], options: { readonly broken?: boolean } = {}): LearnedPickSwitchStore {
  const enabledRow = (workspaceId: bigint) => rows.find((row) => row.workspaceId === workspaceId && row.disabledAt === null);
  const listRecord = (row: Row): LearnedPickSwitchListRecord => ({
    workspaceId: row.workspaceId,
    supplierPartyId: row.supplierPartyId,
    enabledAt: row.enabledAt,
    enabledByPrincipalId: row.enabledByPrincipalId,
    workspaceName: `워크스페이스 ${row.workspaceId}`,
    supplierLabel: row.supplierPartyId === CHEONGSOL ? "청솔푸드" : "오뚜기축산",
    businessNumber: null,
  });
  return {
    findEnabled: async (_transaction, workspaceId) => {
      if (options.broken) throw new Error("앱 표에 닿지 못했다");
      const row = enabledRow(workspaceId);
      return row === undefined ? null : listRecord(row);
    },
    listEnabled: async (_transaction, limit) =>
      rows.filter((row) => row.disabledAt === null).slice(0, limit).map(listRecord),
    findWorkspaceName: async (_transaction, workspaceId) => (workspaceId === 404n ? null : `워크스페이스 ${workspaceId}`),
    enable: async (_transaction, input) => {
      if (enabledRow(input.workspaceId) !== undefined) throw new Error("learned_pick_enablement_active_key 위반");
      rows.push({
        workspaceId: input.workspaceId,
        supplierPartyId: input.supplierPartyId,
        enabledAt: input.at,
        enabledByPrincipalId: input.actorPrincipalId,
        disabledAt: null,
        disabledByPrincipalId: null,
      });
    },
    disable: async (_transaction, input) => {
      const row = enabledRow(input.workspaceId);
      if (row === undefined) return false;
      row.disabledAt = input.at;
      row.disabledByPrincipalId = input.actorPrincipalId;
      return true;
    },
  };
}

function administer(rows: Row[], options: {
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly broken?: boolean;
} = {}) {
  const unitOfWork = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const businesses: RegisteredBusinessReader = {
    find: async () => ({ kind: "not-found" }),
    list: async () => options.businesses ?? [linked(CHEONGSOL), linked(OTTOGI)],
  };
  return new AdministerLearnedPickSwitch(unitOfWork, businesses, memoryStore(rows, options), fixedClock(now));
}

function enabledRow(workspaceId: bigint, supplierPartyId: bigint): Row {
  return {
    workspaceId,
    supplierPartyId,
    enabledAt: Temporal.Instant.from("2026-12-05T00:00:00Z"),
    enabledByPrincipalId: 1n,
    disabledAt: null,
    disabledByPrincipalId: null,
  };
}

describe("운영자 학습 맞춤 스위치", () => {
  test("등록에 이어진 업체를 켜면 켠 운영자와 시각을 남기고 그 줄을 돌려준다", async () => {
    const rows: Row[] = [];
    const outcome = await new EffectRunner().run(administer(rows).enable({ workspaceId: 4n, supplierPartyId: CHEONGSOL, actorPrincipalId: 1n }));
    expect(outcome).toMatchObject({
      kind: "enabled",
      switch: { workspaceId: 4n, supplierPartyId: CHEONGSOL, enabledByPrincipalId: 1n, linked: true, supplierLabel: "청솔푸드" },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.enabledAt).toEqual(now);
  });

  test("같은 워크스페이스에 다른 업체가 켜져 있으면 둘째 켜기를 거절하고 켜진 업체를 알려 준다", async () => {
    const rows = [enabledRow(4n, CHEONGSOL)];
    const outcome = await new EffectRunner().run(administer(rows).enable({ workspaceId: 4n, supplierPartyId: OTTOGI, actorPrincipalId: 1n }));
    expect(outcome).toEqual({
      kind: "rejected",
      rejection: { reason: "workspace-has-enabled-firm", enabledSupplierPartyId: CHEONGSOL },
    });
    expect(rows).toHaveLength(1);
  });

  test("이미 켠 업체를 다시 켜면 줄을 늘리지 않고 그 줄을 그대로 돌려준다", async () => {
    const rows = [enabledRow(4n, CHEONGSOL)];
    const outcome = await new EffectRunner().run(administer(rows).enable({ workspaceId: 4n, supplierPartyId: CHEONGSOL, actorPrincipalId: 2n }));
    expect(outcome).toMatchObject({ kind: "enabled", switch: { enabledByPrincipalId: 1n } });
    expect(rows).toHaveLength(1);
  });

  test("워크스페이스 등록에 이어지지 않은 업체는 켜지 않는다", async () => {
    const rows: Row[] = [];
    const outcome = await new EffectRunner().run(administer(rows, { businesses: [linked(OTTOGI)] })
      .enable({ workspaceId: 4n, supplierPartyId: CHEONGSOL, actorPrincipalId: 1n }));
    expect(outcome).toEqual({ kind: "rejected", rejection: { reason: "firm-not-linked" } });
    expect(rows).toHaveLength(0);
  });

  test("없는 워크스페이스는 거절 사유가 아니라 없음 실패다", async () => {
    const failure = await new EffectRunner().run(administer([]).enable({ workspaceId: 404n, supplierPartyId: CHEONGSOL, actorPrincipalId: 1n }))
      .then(() => null, (error: unknown) => error);
    expect(failure).toBeInstanceOf(LearnedPickWorkspaceNotFound);
  });

  test("끄면 줄을 지우지 않고 끈 운영자와 시각을 채우며, 켜진 줄이 없으면 켜진 적 없음으로 거절한다", async () => {
    const rows = [enabledRow(4n, CHEONGSOL)];
    const subject = administer(rows);
    expect(await new EffectRunner().run(subject.disable({ workspaceId: 4n, actorPrincipalId: 2n }))).toEqual({ kind: "disabled", disabledAt: now });
    expect(rows).toEqual([{ ...enabledRow(4n, CHEONGSOL), disabledAt: now, disabledByPrincipalId: 2n }]);
    expect(await new EffectRunner().run(subject.disable({ workspaceId: 4n, actorPrincipalId: 2n })))
      .toEqual({ kind: "rejected", rejection: { reason: "not-enabled" } });
  });

  test("끈 뒤에는 같은 워크스페이스에서 다른 업체를 켤 수 있다", async () => {
    const rows = [{ ...enabledRow(4n, CHEONGSOL), disabledAt: now, disabledByPrincipalId: 2n }];
    const outcome = await new EffectRunner().run(administer(rows).enable({ workspaceId: 4n, supplierPartyId: OTTOGI, actorPrincipalId: 1n }));
    expect(outcome).toMatchObject({ kind: "enabled", switch: { supplierPartyId: OTTOGI } });
    expect(rows).toHaveLength(2);
  });

  test("목록은 켜진 줄마다 지금 등록 연결을 다시 대조해 끊긴 업체를 드러낸다", async () => {
    const rows = [enabledRow(4n, CHEONGSOL)];
    const record = await new EffectRunner().run(administer(rows, { businesses: [linked(OTTOGI)] }).list());
    expect(record.asOf).toEqual(now);
    expect(record.switches.map((entry) => [entry.supplierPartyId, entry.linked])).toEqual([[CHEONGSOL, false]]);
  });

  test("저장소에 닿지 못하면 의존 장애로 닫는다", async () => {
    const failure = await new EffectRunner().run(administer([], { broken: true }).enable({ workspaceId: 4n, supplierPartyId: CHEONGSOL, actorPrincipalId: 1n }))
      .then(() => null, (error: unknown) => error);
    expect(failure).toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});
