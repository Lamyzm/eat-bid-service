/** @module 책임: 점검 계정 하나의 로그인 사용자를 DB에서 찾는다(ADR 0151). 세션을 내주는 쪽은 계정을 고르지 않고 이 답만 쓴다. */
import { sql, type SQL } from "drizzle-orm";
import { AUTH_IDENTITY_ISSUER, AUTH_IDENTITY_PROVIDER } from "../auth/auth-identity";
import { firstRow } from "./sql-values";

/**
 * 점검 계정이 없거나 아래 조건에 맞지 않으면 null이다.
 * - 들어갈 수 있는 사람이 정확히 하나다. 다른 사람이 들어 있으면 그 사람의 세션을 만들게 된다.
 * - 그 사람의 기본 계정이 점검 계정이다. 로그인한 요청의 계정은 기본 계정으로 정해지므로, 다르면 다른 계정으로 들어간다.
 * - 운영자 권한이 없다.
 * - 취소되지 않은 이용권이 없다. 있으면 값 계산 대상과 번호 묶음에 고객으로 들어간다.
 * - 로그인 제공자의 계정이 이어져 있지 않다. 이어져 있으면 사람이 로그인 화면으로 들어올 수 있다.
 */
export async function findSpeedProbeSubject(database: { execute(query: SQL): PromiseLike<unknown> }): Promise<string | null> {
  const row = await firstRow<{ readonly subject: string | null }>(database, sql`
    select case when count(*) = 1
                 and bool_and(home.workspace_id = workspace.workspace_id)
                 and not bool_or(exists (select 1 from app.operator_grant granted
                                          where granted.principal_id = membership.principal_id and granted.revoked_at is null))
                 and not bool_or(exists (select 1 from app.account_pass pass
                                          where pass.workspace_id = workspace.workspace_id and pass.canceled_at is null))
                 and not bool_or(exists (select 1 from app.auth_account linked where linked."userId" = identity.subject))
                then min(identity.subject) end as subject
      from app.workspace workspace
      join app.workspace_membership membership on membership.workspace_id = workspace.workspace_id
      left join app.principal_default_workspace home on home.principal_id = membership.principal_id
      left join app.identity_subject identity
        on identity.principal_id = membership.principal_id
       and identity.provider = ${AUTH_IDENTITY_PROVIDER} and identity.issuer = ${AUTH_IDENTITY_ISSUER}
     where workspace.kind = 'probe'
  `);
  return row?.subject ?? null;
}
