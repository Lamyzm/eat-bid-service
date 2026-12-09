/**
 * @module 책임: 계정의 첫 사업장 등록과 같은 거래 안에서, 운영자에게 보낼 새 고객 사실을 `app.operator_event` 한 줄로 굳힌다(ADR 0089 결정 10).
 *
 * 왜 등록 거래 안인가: 거래 밖에서 쓰면 등록은 됐는데 사건이 빠지거나(새 고객이 알림 없이 묻힘) 등록이 되감겼는데 사건만 남는다(없는 고객 알림).
 * 서버는 보내지 않는다 — 텔레그램 토큰도 스케줄러도 갖지 않고(AGENTS 9), 15분 감시가 이 줄을 읽어 보낸다.
 *
 * 담는 것은 고객 번호·번호 앞 3자리·그때의 eaT 상호·같은 번호를 가진 다른 계정이다. 사용자가 넣은 글·Google 이름·메일은 담지 않는다 —
 * 텔레그램으로 나가는 줄이다.
 */
import { sql } from "drizzle-orm";

import type { RegisteredBusinessRecord } from "../../application/account-repository";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { identifier, rows, type AccountDatabase } from "./account-sql";
import { readSupplierLabels } from "./registered-business-queries";

export async function recordNewCustomerIfFirst(
  transaction: AccountDatabase,
  workspaceId: bigint,
  business: RegisteredBusinessRecord,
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
     order by workspace_id
  `)).map((row) => identifier(row.workspace_id));

  // 연결이 하나로 정해졌을 때만 상호를 싣는다. 갈리거나 미관측이면 비운다 — 고르면 남의 상호가 알림에 실린다.
  const eatFirmName = business.supplier.kind === "linked"
    ? (await readSupplierLabels(transaction, [business.supplier.supplierPartyId])).get(business.supplier.supplierPartyId) ?? null
    : null;

  // 등록 시각과 같은 시계(now())로 적는다. 같은 거래라 now()는 등록 행의 registered_at과 같은 값이다.
  await transaction.execute(sql`
    insert into app.operator_event
      (workspace_id, kind, occurred_at, business_number_prefix, eat_firm_name, same_number_workspace_ids)
    values (
      ${workspaceId}, 'customer_registered', now(), ${business.businessNumber.slice(0, 3)}, ${eatFirmName},
      ${bigintArrayLiteral(others)}::bigint[]
    )
    on conflict (workspace_id) where kind = 'customer_registered' do nothing
  `);
}
