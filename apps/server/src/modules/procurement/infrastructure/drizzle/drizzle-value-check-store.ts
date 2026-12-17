/**
 * @module 책임: 확인 대상 port를 `app.value_check_target`의 조회·INSERT·빼기 UPDATE와 mart 성적 build 원장의 상태 조회로 구현한다(ADR 0090 결정 8).
 *
 * 줄을 지우지 않는다. 빼기는 뺀 시각과 뺀 운영자를 채우는 UPDATE이고, 업체마다 확인 중인 줄 하나는 표의 부분 unique가 지킨다. 계산 상태는
 * dataplane이 쓰는 `mart.value_model_score_target`과 `mart.build`에서 읽는다 — 서버는 mart에 쓰지 않는다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type {
  ValueCheckPeriodMonths,
  ValueCheckRunRecord,
  ValueCheckStore,
  ValueCheckTargetRecord,
} from "../../application/value-check-store";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { observedBusinessNumber } from "./drizzle-operator-firm-reader";
import { latestSupplierLabelLateral } from "./operator-firm-queries";
import { bigintValue, observedLabel } from "./postgres-row-values";

type TargetRow = Readonly<{
  value_check_target_id: string;
  supplier_party_id: string;
  reason: string;
  added_at: string;
  added_by_principal_id: string;
  supplier_label: string | null;
  business_number_code: string | null;
  run_status: ValueCheckRunRecord["status"] | null;
  run_started_at: string | null;
  run_activated_at: string | null;
  run_failure_category: string | null;
  in_active_score: boolean;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

function execute(transaction: TransactionHandle, query: SQL): Promise<unknown> {
  return (transactionDatabase(transaction) as AuctionReadDatabase).execute(query);
}

function runOf(row: TargetRow): ValueCheckRunRecord | null {
  if (row.run_status === null || row.run_started_at === null) return null;
  return {
    status: row.run_status,
    startedAt: instantOf(row.run_started_at),
    activatedAt: row.run_activated_at === null ? null : instantOf(row.run_activated_at),
    failureCategory: row.run_failure_category,
  };
}

export class DrizzleValueCheckStore implements ValueCheckStore {
  async listActive(transaction: TransactionHandle, limit: number): Promise<readonly ValueCheckTargetRecord[]> {
    // 성적은 업체 키다(ADR 0123) — 같은 업체가 값 받는 업체로도 계산됐으면 그 성적이 이 확인 대상의 성적이다.
    // 마지막 계산 build는 그 업체를 자기 build에서 새로 계산한 줄(`computed_in_build_id = build_id`) 가운데 가장 늦은 것이다. 옮겨 온
    // 줄은 계산이 아니라 복사라 상태를 정하지 않는다.
    const result = await execute(transaction, sql`
      select target.value_check_target_id::text as value_check_target_id,
             target.supplier_party_id::text as supplier_party_id,
             target.reason,
             to_char(target.added_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as added_at,
             target.added_by_principal_id::text as added_by_principal_id,
             label.supplier_label,
             number.code as business_number_code,
             run.status as run_status,
             to_char(run.started_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as run_started_at,
             to_char(run.activated_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as run_activated_at,
             run.failure_category as run_failure_category,
             exists (
               select 1
                 from mart.value_model_score_target live
                 join mart.build live_build on live_build.build_id = live.build_id
                where live.supplier_party_id = target.supplier_party_id
                  and live_build.mart_name = 'value_model_score' and live_build.status = 'active'
                  -- 운영자가 더 긴 기간을 고르면 짧은 성적은 그 기간을 담지 못한다(#1041). 끝 달에서 기간만큼 거슬러 간 첫 달까지 있어야 끝이다.
                  and live.from_month_kst <= (live.to_month_kst - make_interval(months => target.period_months - 1))::date
             ) as in_active_score
        from app.value_check_target target
        left join core.supplier_party party on party.supplier_party_id = target.supplier_party_id
        left join core.code_value number on number.code_value_id = party.business_number_code_value_id
        left join ${latestSupplierLabelLateral(sql`target.supplier_party_id`, null)} label on true
        left join lateral (
          select build.status, build.started_at, build.activated_at, build.failure_category
            from mart.value_model_score_target computed
            join mart.build build on build.build_id = computed.build_id
           where computed.supplier_party_id = target.supplier_party_id
             and computed.computed_in_build_id = computed.build_id
           order by computed.build_id desc
           limit 1
        ) run on true
       where target.removed_at is null
       order by target.added_at desc, target.value_check_target_id desc
       limit ${limit}`);
    return rows<TargetRow>(result).map((row) => ({
      valueCheckTargetId: bigintValue(row.value_check_target_id),
      supplierPartyId: bigintValue(row.supplier_party_id),
      reason: row.reason,
      addedAt: instantOf(row.added_at),
      addedByPrincipalId: bigintValue(row.added_by_principal_id),
      supplierLabel: observedLabel(row.supplier_label),
      businessNumber: observedBusinessNumber(row.business_number_code),
      lastRun: runOf(row),
      inActiveScore: row.in_active_score,
    }));
  }

  async findActiveByParty(transaction: TransactionHandle, supplierPartyId: bigint): Promise<bigint | null> {
    const [row] = rows<{ value_check_target_id: string }>(await execute(transaction, sql`
      select target.value_check_target_id::text as value_check_target_id
        from app.value_check_target target
       where target.supplier_party_id = ${supplierPartyId}::bigint and target.removed_at is null`));
    return row === undefined ? null : bigintValue(row.value_check_target_id);
  }

  async add(transaction: TransactionHandle, input: {
    readonly businessNumber: string;
    readonly supplierPartyId: bigint;
    readonly reason: string;
    readonly periodMonths: ValueCheckPeriodMonths | null;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<bigint> {
    const [row] = rows<{ value_check_target_id: string }>(await execute(transaction, sql`
      insert into app.value_check_target (business_number, supplier_party_id, reason, added_at, added_by_principal_id, period_months)
      values (${input.businessNumber}, ${input.supplierPartyId}::bigint, ${input.reason}, ${input.at.toString()}::timestamptz,
              ${input.actorPrincipalId}::bigint,
              coalesce(${input.periodMonths}::smallint, (
                select previous.period_months from app.value_check_target previous
                 where previous.supplier_party_id = ${input.supplierPartyId}::bigint
                 order by previous.added_at desc, previous.value_check_target_id desc
                 limit 1), 12))
      returning value_check_target_id::text as value_check_target_id`));
    if (row === undefined) throw new Error("확인 대상 INSERT가 번호를 돌려주지 않았다");
    return bigintValue(row.value_check_target_id);
  }

  async remove(transaction: TransactionHandle, input: {
    readonly valueCheckTargetId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<boolean> {
    const result = await execute(transaction, sql`
      update app.value_check_target
         set removed_at = greatest(${input.at.toString()}::timestamptz, added_at),
             removed_by_principal_id = ${input.actorPrincipalId}::bigint
       where value_check_target_id = ${input.valueCheckTargetId}::bigint and removed_at is null
       returning value_check_target_id`);
    return rows(result).length > 0;
  }
}
