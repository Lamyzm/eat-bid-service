/**
 * @module 책임: 사업장 등록·이용권 쓰기와 같은 거래 안에서, 운영자에게 보낼 사실을 `app.operator_event` 한 줄로 굳힌다(ADR 0089 결정 10).
 *
 * 왜 account 모듈에 두는가: 사건에 담는 eaT 상호는 "계정의 사업장 → 업체 연결 → 최근 명단 이름"이고, 그 연결 규칙(번호 표기 둘의 정확 대조, 갈리면
 * 고르지 않음)의 주인이 이 모듈이다(`registered-business-queries.ts`). 이용권 쓰기(entitlement)도 같은 규칙으로 상호를 담아야 하므로 여기서 함수로
 * 낸다 — 규칙을 복사하면 둘이 갈린다. 이 파일은 줄을 쓰기만 하고 상호는 호출자가 그 규칙으로 읽어 넘긴다.
 *
 * 왜 등록 거래 안인가: 거래 밖에서 쓰면 등록은 됐는데 사건이 빠지거나(새 고객이 알림 없이 묻힘) 등록이 되감겼는데 사건만 남는다(없는 고객 알림).
 * 서버는 보내지 않는다 — 텔레그램 토큰도 스케줄러도 갖지 않고(AGENTS 9), 15분 감시가 이 줄을 읽어 보낸다.
 * 사용자가 넣은 글·Google 이름·메일은 담지 않는다 — 텔레그램으로 나가는 줄이다.
 * 고객이 아닌 계정(점검 계정과 체험 계정)의 일은 남기지 않는다. 운영자가 고객의 일로 읽는다(ADR 0159).
 */
import { sql } from "drizzle-orm";

import type { RegisteredBusinessRecord } from "../../application/account-repository";
import { decidedBusinessSlots } from "../../../../platform/database/decided-business-slots";
import { isCustomerWorkspace } from "../../../../platform/database/customer-workspace";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { identifier, rows, type AccountDatabase } from "./account-sql";

export async function recordNewCustomerIfFirst(
  transaction: AccountDatabase,
  workspaceId: bigint,
  business: RegisteredBusinessRecord,
  eatFirmName: string | null,
): Promise<void> {
  // 회수한 등록까지 센다. 사업장을 지웠다가 다시 넣은 계정은 새 고객이 아니다. 계정 행은 호출자가 이미 잠가 동시 등록이 둘 다 "첫"이 되지 않는다.
  const earlier = rows<{ found: boolean }>(await transaction.execute(sql`
    select exists (
      select 1 from app.registered_business
       where workspace_id = ${workspaceId}
         and registered_business_id <> ${business.registeredBusinessId}
    ) as found
  `))[0];
  if (earlier?.found) return;

  const others = rows<{ workspace_id: string | bigint }>(await transaction.execute(sql`
    select distinct workspace_id
      from app.registered_business
     where business_number = ${business.businessNumber}
       and revoked_at is null
       and workspace_id <> ${workspaceId}
       and ${isCustomerWorkspace(sql`workspace_id`)}
     order by workspace_id
  `)).map((row) => identifier(row.workspace_id));


  // 등록 시각과 같은 시계(now())로 적는다. 같은 거래라 now()는 등록 행의 registered_at과 같은 값이다.
  await transaction.execute(sql`
    insert into app.operator_event
      (workspace_id, kind, occurred_at, business_number_prefix, eat_firm_name, same_number_workspace_ids)
    select ${workspaceId}::bigint, 'customer_registered', now(), ${business.businessNumber.slice(0, 3)}, ${eatFirmName},
           ${bigintArrayLiteral(others)}::bigint[]
     where ${isCustomerWorkspace(sql`${workspaceId}::bigint`)}
    on conflict (workspace_id) where kind = 'customer_registered' do nothing
  `);
}

/**
 * 등록을 마친 사업장 수가 운영자가 정한 칸 수보다 많으면 한 줄을 남긴다(ADR 0146 결정 4). 등록의 결과는 바꾸지 않는다 — 넘은 사업장도 등록되고 값을
 * 받는다. 칸 수를 정한 적이 없는 계정은 남기지 않는다.
 *
 * 칸 수를 쓰는 표는 entitlement의 것이라 읽는 규칙은 공용 조각에서 가져온다. 이용권 모듈이 이 모듈의 등록·사건 함수를 쓰므로 거꾸로 import하면 두
 * 모듈이 서로를 부른다. 호출자가 계정 행을 잠갔고 칸 수를 쓰는 쪽도 같은 행을 잠그므로, 여기서 읽는 칸 수는 이 등록이 끝날 때까지 바뀌지 않는다.
 */
export async function recordBusinessSlotsExceededIfOver(transaction: AccountDatabase, workspaceId: bigint): Promise<void> {
  await transaction.execute(sql`
    insert into app.operator_event (workspace_id, kind, occurred_at, active_business_count, business_slots)
    select ${workspaceId}::bigint, 'business_slots_exceeded', now(), registered.active_count, decided.slots
      from (select count(*)::int as active_count
              from app.registered_business
             where workspace_id = ${workspaceId}::bigint and revoked_at is null) registered
      cross join (select ${decidedBusinessSlots(sql`${workspaceId}::bigint`)} as slots) decided
     where registered.active_count > decided.slots and ${isCustomerWorkspace(sql`${workspaceId}::bigint`)}
  `);
}

/**
 * 이용권을 쓴 거래 안에서 그 계정의 이용권 사건 한 줄을 남긴다. 호출자는 계정 행을 잠근 채 이용권 줄을 모두 바꾼 뒤 부른다 — 그래야 담는 끝이
 * 이 거래가 남긴 최종 상태다.
 *
 * 담는 끝은 살아 있는(취소되지 않은) 기간 가운데 가장 늦은 끝이다. 없으면 비운다. 상호는 그 계정의 첫 살아 있는 사업장 것이다(운영 화면의
 * 고객 이름 기본값과 같은 자리, `docs/product/admin-area.md` §9.1) — 호출자가 `firstBusinessEatFirmName`으로 같은 거래에서 읽어 넘긴다.
 */
export async function recordAccountPassChanged(
  transaction: AccountDatabase,
  workspaceId: bigint,
  eatFirmName: string | null,
): Promise<void> {
  await transaction.execute(sql`
    insert into app.operator_event (workspace_id, kind, occurred_at, eat_firm_name, account_pass_ends_at)
    select ${workspaceId}::bigint, 'account_pass_changed', now(), ${eatFirmName},
           (select max(pass.ends_at) from app.account_pass pass
             where pass.workspace_id = ${workspaceId} and pass.canceled_at is null)
     where ${isCustomerWorkspace(sql`${workspaceId}::bigint`)}
  `);
}
