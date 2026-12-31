/**
 * @module 책임: 화면 속도를 재는 점검 계정을 고객 조회에서 빼는 SQL 조건 하나를 소유한다(ADR 0151).
 *
 * 고객을 세거나 고르거나 견주는 조회가 모두 이 조건을 쓴다. 이용권이 있는 계정만 읽는 조회는 쓰지 않는다. 점검 계정에는 이용권 줄이 없어 저절로 빠진다.
 */
import { sql, type SQL } from "drizzle-orm";

/** 점검 계정은 DB가 하나로 막아 두었다(`workspace_single_probe_key`). 그래서 줄마다 묻지 않고 한 번 읽은 번호와 견준다. */
export function notProbeWorkspace(workspaceId: SQL): SQL {
  return sql`${workspaceId} is distinct from (select probe.workspace_id from app.workspace probe where probe.kind = 'probe')`;
}
