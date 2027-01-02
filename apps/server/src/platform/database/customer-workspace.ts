/**
 * @module 책임: 고객이 아닌 계정을 고객 조회에서 빼는 SQL 조건을 소유한다. 고객이 아닌 계정은 화면 속도를 재는 점검 계정(ADR 0151)과 고객의 화면을 그대로
 * 여는 체험 계정(ADR 0159)이다.
 *
 * 고객을 세거나 고르거나 견주는 조회가 모두 이 조건을 쓴다. 체험 계정은 이용권과 자리가 있어, 이용권이 있는 계정만 읽는 조회에서도 저절로 빠지지 않는다.
 * 다른 계정이 이미 등록한 사업자번호를 막거나 자리의 중복을 알리는 판정도 같은 조건을 써야 한다. 체험 계정에 먼저 넣어 본 업체가 나중에 가입할 때 막히면
 * 안 된다.
 */
import { sql, type SQL } from "drizzle-orm";

/**
 * 고객이 아닌 계정은 종류마다 하나뿐이다(`workspace_single_probe_key`, `workspace_single_trial_key`). 그래서 줄마다 묻지 않고 한 번 읽은 번호들과 견준다.
 * 계정이 없는 줄(null)은 그대로 둔다. 계정에 묶이지 않은 일을 세는 조회가 그 줄을 잃지 않게 하려는 것이다.
 */
export function isCustomerWorkspace(workspaceId: SQL): SQL {
  return sql`(${workspaceId} = any(array(select other.workspace_id from app.workspace other where other.kind <> 'customer'))) is not true`;
}

/** 체험 계정인가. 체험 계정이 없으면 모든 줄에서 거짓이다. */
export function isTrialWorkspace(workspaceId: SQL): SQL {
  return sql`(${workspaceId} = (select trial.workspace_id from app.workspace trial where trial.kind = 'trial')) is true`;
}

/**
 * 고객 계정이거나, 지금 묻는(`askedBy`) 체험 계정인가. 체험 계정의 화면에는 자기 자리와 사업장이 실려야 하고, 다른 계정이 물을 때는 빠져야 한다. 묻는 계정이
 * 없으면(null) 고객만 남는다.
 */
export function isCustomerOrAskingTrial(workspaceId: SQL, askedBy: bigint | null): SQL {
  return sql`(${isCustomerWorkspace(workspaceId)} or (${workspaceId} = ${askedBy}::bigint and ${isTrialWorkspace(workspaceId)}))`;
}
