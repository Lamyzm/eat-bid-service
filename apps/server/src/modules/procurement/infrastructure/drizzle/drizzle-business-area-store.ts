/**
 * @module 책임: 운영자 사업장 지역 port를 `app.registered_business_eligibility_area` 통째 교체(바뀐 코드는 변경 이력 한 줄)와 모든 계정의
 * 지역 모르는 등록 조회로 구현한다(#482, ADR 0094 결정 4).
 *
 * 지역 모름 판정은 넣을 공고 목록과 같은 `businessAreaQuery`로 한다 — 두 SQL이면 운영자 할 일과 고객 목록이 서로 다른 사업장을
 * "지역 모름"으로 센다.
 */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { rows, type AccountDatabase } from "../../../account/infrastructure/drizzle/account-sql";
import {
  readActiveBusinessesOfAllWorkspaces,
  readSupplierLabels,
} from "../../../account/infrastructure/drizzle/registered-business-queries";
import type {
  BusinessAreaStore,
  ReplaceBusinessAreasResult,
  UnsetBusinessRecord,
  UnsetBusinessSupplier,
} from "../../application/administer-business-areas";
import type { BusinessAreaWindow } from "../../application/business-area-reader";
import type { RegisteredSupplierEvidence } from "../../../account/application/account-repository";
import { businessAreaQuery } from "./drizzle-business-area-reader";
import { bigintValue } from "./postgres-row-values";

type AreaRow = Readonly<{
  registered_business_id: string;
  bid_areas: readonly unknown[] | null;
  operator_areas: readonly unknown[] | null;
}>;

function database(transaction: TransactionHandle): AccountDatabase {
  return transactionDatabase(transaction) as AccountDatabase;
}

function execute(transaction: TransactionHandle, query: SQL): Promise<unknown> {
  return database(transaction).execute(query);
}

function byValue(left: bigint, right: bigint): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function supplierOf(evidence: RegisteredSupplierEvidence): UnsetBusinessSupplier {
  if (evidence.kind === "evidence-conflict") return "conflict";
  return evidence.kind === "linked" ? "linked" : "unobserved";
}

export class DrizzleBusinessAreaStore implements BusinessAreaStore {
  async workspaceExists(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean> {
    const result = await execute(transaction, sql`
      select 1 from app.workspace where workspace_id = ${workspaceId}
    `);
    return rows(result).length > 0;
  }

  async replace(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly registeredBusinessId: bigint;
    readonly codeValueIds: readonly bigint[];
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<ReplaceBusinessAreasResult> {
    // 등록 줄을 잠근다. 같은 사업장을 두 운영자가 동시에 바꾸면 줄을 세워 지우고 넣는 사이에 다른 쪽 줄이 섞이지 않게 한다.
    const owned = await execute(transaction, sql`
      select registration.registered_business_id
        from app.registered_business registration
       where registration.registered_business_id = ${input.registeredBusinessId}
         and registration.workspace_id = ${input.workspaceId}
         and registration.revoked_at is null
       for update
    `);
    if (rows(owned).length === 0) return { kind: "business-not-found" };
    if (input.codeValueIds.length > 0) {
      const matched = await execute(transaction, sql`
        select code.code_value_id::text as code_value_id
          from core.code_value code
          join core.code_scheme scheme
            on scheme.code_scheme_id = code.code_scheme_id
           and scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
         where code.code_value_id = any(${bigintArrayLiteral(input.codeValueIds)}::bigint[])
      `);
      const found = new Set(rows<{ code_value_id: string }>(matched).map((row) => bigintValue(row.code_value_id)));
      const strangers = input.codeValueIds.filter((id) => !found.has(id));
      if (strangers.length > 0) return { kind: "not-eligibility-area", codeValueIds: strangers };
    }
    // 바꾸기 전 코드를 지우면서 받아 둔다. 더한 코드·뺀 코드를 이력 한 줄로 남긴다(ADR 0094 결정 4) — 이 표는 통째로 바꿔 마지막 처리자만 남기기 때문이다.
    const before = new Set(rows<{ code_value_id: string }>(await execute(transaction, sql`
      delete from app.registered_business_eligibility_area
       where registered_business_id = ${input.registeredBusinessId}
      returning eligibility_area_code_value_id::text as code_value_id
    `)).map((row) => bigintValue(row.code_value_id)));
    const after = new Set(input.codeValueIds);
    const added = [...after].filter((id) => !before.has(id)).sort(byValue);
    const removed = [...before].filter((id) => !after.has(id)).sort(byValue);
    if (added.length + removed.length > 0) {
      await execute(transaction, sql`
        insert into app.registered_business_area_change
          (registered_business_id, added_code_value_ids, removed_code_value_ids, changed_by_principal_id, changed_at)
        values (
          ${input.registeredBusinessId}, ${bigintArrayLiteral(added)}::bigint[], ${bigintArrayLiteral(removed)}::bigint[],
          ${input.actorPrincipalId}, ${input.at.toString()}::timestamptz
        )
      `);
    }
    if (input.codeValueIds.length > 0) {
      await execute(transaction, sql`
        insert into app.registered_business_eligibility_area
          (registered_business_id, eligibility_area_code_value_id, set_by_principal_id, set_at)
        select ${input.registeredBusinessId}, area.code_value_id, ${input.actorPrincipalId}, ${input.at.toString()}::timestamptz
          from unnest(${bigintArrayLiteral(input.codeValueIds)}::bigint[]) as area(code_value_id)
      `);
    }
    return { kind: "replaced" };
  }

  async listUnset(transaction: TransactionHandle, window: BusinessAreaWindow, scope: {
    readonly workspaceIds: readonly bigint[] | null;
    readonly offset: number;
    readonly limit: number;
  }): Promise<{
    readonly items: readonly UnsetBusinessRecord[];
    readonly count: number;
  }> {
    const db = database(transaction);
    const wanted = scope.workspaceIds === null ? null : new Set(scope.workspaceIds);
    // 대상 계정만 남긴 뒤 지역을 읽는다. 지역 판정 SQL은 넣을 공고 목록과 같은 것을 써야 하므로 여기서 다시 쓰지 않는다.
    const businesses = (await readActiveBusinessesOfAllWorkspaces(db))
      .filter((business) => wanted === null || wanted.has(business.workspaceId));
    if (businesses.length === 0) return { items: [], count: 0 };
    const areas = await db.execute(businessAreaQuery(
      businesses.map((business) => business.registeredBusinessId),
      businesses.map((business) => business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null),
      window,
    ));
    const known = new Set(rows<AreaRow>(areas)
      .filter((row) => (row.bid_areas?.length ?? 0) > 0 || (row.operator_areas?.length ?? 0) > 0)
      .map((row) => bigintValue(row.registered_business_id)));
    // 오래 기다린 사업장이 먼저다. 계정 순으로 읽었으므로 등록 시각으로 다시 줄 세운다.
    const unset = businesses
      .filter((business) => !known.has(business.registeredBusinessId))
      .sort((left, right) => left.registeredAt.epochNanoseconds < right.registeredAt.epochNanoseconds ? -1
        : left.registeredAt.epochNanoseconds > right.registeredAt.epochNanoseconds ? 1
        : left.registeredBusinessId < right.registeredBusinessId ? -1 : 1);
    const shown = unset.slice(scope.offset, scope.offset + scope.limit);
    const labels = await readSupplierLabels(db, shown.flatMap((business) =>
      business.supplier.kind === "linked" ? [business.supplier.supplierPartyId] : []));
    return {
      items: shown.map((business): UnsetBusinessRecord => ({
        workspaceId: business.workspaceId,
        registeredBusinessId: business.registeredBusinessId,
        businessNumber: business.businessNumber,
        registeredAt: business.registeredAt,
        label: business.supplier.kind === "linked" ? labels.get(business.supplier.supplierPartyId) ?? null : null,
        supplier: supplierOf(business.supplier),
      })),
      count: unset.length,
    };
  }
}
