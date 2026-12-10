import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import type { RegisteredSupplierEvidence } from "../../account/application/account-repository";
import type { BusinessNumberSupplierReader } from "../../account/application/registered-business-reader";
import { AdministerValueCheck, ValueCheckReasonBlank, valueCheckStatusOf } from "./administer-value-check";
import type { ValueCheckRunRecord, ValueCheckStore, ValueCheckTargetRecord } from "./value-check-store";

const DONGWON = 248n;
const now = Temporal.Instant.from("2026-12-10T01:00:00Z");
const started = Temporal.Instant.from("2026-12-10T01:05:00Z");
const finished = Temporal.Instant.from("2026-12-10T01:11:00Z");

interface Row {
  id: bigint;
  supplierPartyId: bigint;
  reason: string;
  addedAt: Temporal.Instant;
  removedAt: Temporal.Instant | null;
}

/** 표 하나를 흉내 낸 저장소다. 업체마다 확인 중인 줄 하나는 부분 unique처럼 쓰기에서 막는다. */
function memoryStore(rows: Row[]): ValueCheckStore {
  const record = (row: Row): ValueCheckTargetRecord => ({
    valueCheckTargetId: row.id,
    supplierPartyId: row.supplierPartyId,
    reason: row.reason,
    addedAt: row.addedAt,
    addedByPrincipalId: 1n,
    supplierLabel: "동원축산",
    businessNumber: "2482400480",
    lastRun: null,
    inActiveScore: false,
  });
  return {
    listActive: async (_transaction, limit) => rows.filter((row) => row.removedAt === null).slice(0, limit).map(record),
    findActiveByParty: async (_transaction, supplierPartyId) =>
      rows.find((row) => row.supplierPartyId === supplierPartyId && row.removedAt === null)?.id ?? null,
    add: async (_transaction, input) => {
      if (rows.some((row) => row.supplierPartyId === input.supplierPartyId && row.removedAt === null)) {
        throw new Error("value_check_target_active_party_key 위반");
      }
      const id = BigInt(rows.length + 1);
      rows.push({ id, supplierPartyId: input.supplierPartyId, reason: input.reason, addedAt: input.at, removedAt: null });
      return id;
    },
    remove: async (_transaction, input) => {
      const row = rows.find((candidate) => candidate.id === input.valueCheckTargetId && candidate.removedAt === null);
      if (row === undefined) return false;
      row.removedAt = input.at;
      return true;
    },
  };
}

function administer(rows: Row[], evidence: RegisteredSupplierEvidence = { kind: "linked", supplierPartyId: DONGWON }) {
  const unitOfWork = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const suppliers: BusinessNumberSupplierReader = { supplierOf: async () => evidence };
  return new AdministerValueCheck(unitOfWork, suppliers, memoryStore(rows), fixedClock(now));
}

const run = (status: ValueCheckRunRecord["status"], extra: Partial<ValueCheckRunRecord> = {}): ValueCheckRunRecord => ({
  status,
  startedAt: started,
  activatedAt: null,
  failureCategory: null,
  ...extra,
});

describe("운영자 확인 대상", () => {
  test("번호가 업체 하나에 이어지면 까닭의 앞뒤 공백을 걷어 넣고 대기 상태로 돌려준다", async () => {
    const rows: Row[] = [];
    const outcome = await new EffectRunner().run(
      administer(rows).add({ businessNumber: "2482400480", reason: "  양산 영업 상담 ", actorPrincipalId: 1n }),
    );
    expect(outcome).toMatchObject({
      kind: "added",
      target: { supplierPartyId: DONGWON, reason: "양산 영업 상담", status: { kind: "pending" } },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.addedAt).toEqual(now);
  });

  test("eaT에서 본 적 없는 번호와 업체 둘을 가리키는 번호는 넣지 않고 이유를 돌려준다", async () => {
    const unobserved = await new EffectRunner().run(
      administer([], { kind: "unobserved" }).add({ businessNumber: "2482400480", reason: "상담", actorPrincipalId: 1n }),
    );
    expect(unobserved).toEqual({ kind: "rejected", rejection: { reason: "business-not-observed" } });
    const conflict = await new EffectRunner().run(
      administer([], { kind: "evidence-conflict" }).add({ businessNumber: "2482400480", reason: "상담", actorPrincipalId: 1n }),
    );
    expect(conflict).toEqual({ kind: "rejected", rejection: { reason: "business-evidence-conflict" } });
  });

  test("같은 업체가 이미 확인 중이면 둘째 줄을 쓰지 않고 그 줄 번호를 알려 준다", async () => {
    const rows: Row[] = [{ id: 7n, supplierPartyId: DONGWON, reason: "앞 상담", addedAt: now, removedAt: null }];
    const outcome = await new EffectRunner().run(
      administer(rows).add({ businessNumber: "2482400480", reason: "다시", actorPrincipalId: 1n }),
    );
    expect(outcome).toEqual({ kind: "rejected", rejection: { reason: "already-checking", valueCheckTargetId: 7n } });
    expect(rows).toHaveLength(1);
  });

  test("공백뿐인 까닭은 명령 형식 오류다", async () => {
    await expect(new EffectRunner().run(
      administer([]).add({ businessNumber: "2482400480", reason: "   ", actorPrincipalId: 1n }),
    ).then(() => "통과", (error: unknown) => error)).resolves.toBeInstanceOf(ValueCheckReasonBlank);
  });

  test("빼면 뺀 시각을 남기고, 이미 뺀 줄을 다시 빼면 이유를 돌려준다", async () => {
    const rows: Row[] = [{ id: 7n, supplierPartyId: DONGWON, reason: "상담", addedAt: now, removedAt: null }];
    const first = await new EffectRunner().run(administer(rows).remove({ valueCheckTargetId: 7n, actorPrincipalId: 1n }));
    expect(first).toEqual({ kind: "removed", removedAt: now });
    const second = await new EffectRunner().run(administer(rows).remove({ valueCheckTargetId: 7n, actorPrincipalId: 1n }));
    expect(second).toEqual({ kind: "rejected", rejection: { reason: "not-checking" } });
  });
});

describe("확인 대상 계산 상태 판정", () => {
  test("한 번도 집지 않았으면 대기, 계산 중인 build가 있으면 계산 중이다", () => {
    expect(valueCheckStatusOf(null, false)).toEqual({ kind: "pending" });
    expect(valueCheckStatusOf(run("building"), false)).toEqual({ kind: "computing", startedAt: started });
    expect(valueCheckStatusOf(run("verified"), false)).toEqual({ kind: "computing", startedAt: started });
  });

  test("활성 성적에 줄이 있으면 계산한 build가 뒤 build로 물렸어도 끝이고 시작·공개 시각을 든다", () => {
    expect(valueCheckStatusOf(run("superseded", { activatedAt: finished }), true))
      .toEqual({ kind: "done", startedAt: started, finishedAt: finished });
    expect(valueCheckStatusOf(run("active", { activatedAt: finished }), true))
      .toEqual({ kind: "done", startedAt: started, finishedAt: finished });
  });

  test("마지막 계산이 실패했으면 실패 분류와 함께 실패다", () => {
    expect(valueCheckStatusOf(run("failed", { failureCategory: "CONFIGURATION" }), false))
      .toEqual({ kind: "failed", startedAt: started, failureCategory: "CONFIGURATION" });
  });
});
