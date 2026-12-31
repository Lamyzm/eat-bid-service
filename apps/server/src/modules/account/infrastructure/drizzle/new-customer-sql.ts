/**
 * @module 책임: "새 고객" 판정 SQL 조각 하나를 소유한다(ADR 0094 결정 1, admin-ia spec §3 `할 일 종류의 정의`).
 *
 * 고객 목록 `새 고객` 칩·고객 화면·운영 할 일이 모두 이 조각을 쓴다. 판정이 두 곳에 살면 칩 수와 할 일 묶음 수가 갈린다.
 * 정의: 고객 계정이다(속도를 재는 점검 계정은 등록이 있고 이용권이 없어도 새 고객이 아니다, ADR 0151) ∧ 사업장을 등록한 적이 있다(뺀 사업장 포함 — 등록 기준은 텔레그램 새 고객 알림 `customer_registered`와 같다. 알림의 처리 판정은 사건 줄을 따로 본다) ∧ 이용권 이력이 없다
 * (취소되지 않았고 길이가 0이 아닌 기간 줄이 없다 — 해지가 남기는 빈 줄은 이력이 아니다) ∧ 운영자가 `새 고객에서 빼기`를 누르지 않았다.
 * 빼기의 원천은 `app.workspace.new_customer_dismissed_at`이다. 같은 거래에서 남기는 `operator_event`는 판정에 읽지 않는다.
 */
import { sql, type SQL } from "drizzle-orm";

/** 이용권 이력이 있는가. `pass` 별칭 없이 계정 열 하나로 묻는다. */
export function passHistoryExists(workspaceIdColumn: SQL): SQL {
  return sql`exists (
    select 1 from app.account_pass history_pass
     where history_pass.workspace_id = ${workspaceIdColumn}
       and history_pass.canceled_at is null
       and history_pass.starts_at < history_pass.ends_at
  )`;
}

/** `workspace`는 `app.workspace` 행의 별칭이다(`sql\`workspace\``). 빼기 열을 그 행에서 읽는다. */
export function newCustomerCondition(workspace: SQL): SQL {
  return sql`(
    ${workspace}.kind = 'customer'
    and exists (select 1 from app.registered_business ever where ever.workspace_id = ${workspace}.workspace_id)
    and not ${passHistoryExists(sql`${workspace}.workspace_id`)}
    and ${workspace}.new_customer_dismissed_at is null
  )`;
}
