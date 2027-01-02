/** @module 책임: 점검 계정 하나의 로그인 사용자를 DB에서 찾는다(ADR 0151). 세션을 내주는 쪽은 계정을 고르지 않고 이 답만 쓴다. */
import { sql } from "drizzle-orm";
import { findSealedAccountSubject, type SubjectDatabase } from "./sealed-account-subject";

/** 취소되지 않은 이용권이 있어도 null이다. 이용권이 있으면 값 계산 대상에 들어가고, 재는 화면이 앞 버전과 달라진다. */
export function findSpeedProbeSubject(database: SubjectDatabase): Promise<string | null> {
  return findSealedAccountSubject(database, "probe", sql`not exists (
    select 1 from app.account_pass pass where pass.workspace_id = workspace.workspace_id and pass.canceled_at is null)`);
}
