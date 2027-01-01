/**
 * @module 책임: 계정이 어느 시각에 이용권을 가졌는지의 SQL 조건을 소유한다(ADR 0089 결정 1). 이용권만 묻는 조회, 자리를 함께 묻는 조회, 번호를 나눠 받을
 * 계정을 고르는 조회가 같은 조건을 쓴다. 조건이 갈리면 값은 보이는데 번호를 받지 못하는 계정이 생긴다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

/** 취소하지 않은 이용권의 반열림 `[시작, 끝)` 안이다. `(workspace_id, ends_at)` 색인 하나로 끝난다. */
export function hasActivePass(workspaceId: SQL, at: Temporal.Instant): SQL {
  const instant = sql`${at.toString()}::timestamptz`;
  return sql`exists (
    select 1 from app.account_pass pass
     where pass.workspace_id = ${workspaceId} and pass.canceled_at is null and pass.starts_at <= ${instant} and pass.ends_at > ${instant}
  )`;
}

/**
 * 값을 볼 수 있는 계정이다. 점검 계정은 이용권 줄이 없어도 통과시킨다. 고객이 보는 화면을 끝까지 그려야 속도를 잴 수 있고, 이용권 줄을 만들면 값 계산
 * 대상과 번호를 나눠 받을 계정에 들어간다(ADR 0151).
 */
export function mayReadValues(workspaceId: SQL, at: Temporal.Instant): SQL {
  return sql`(${hasActivePass(workspaceId, at)}
    or exists (select 1 from app.workspace account where account.workspace_id = ${workspaceId} and account.kind = 'probe'))`;
}
