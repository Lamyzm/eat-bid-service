/**
 * @module 책임: 무엇을 업체와의 연락으로 세는지와, 마지막으로 연락한 것 하나를 통화와 연락 기록에서 찾는 SQL 조각을 소유한다(ADR 0158).
 *
 * 메모를 적지 않은 통화는 `app.operator_call`에만 있고, 통화 화면을 거치지 않은 전화·문자는 `app.operator_note`에만 있다. 한쪽만 읽으면 어제 전화한
 * 업체가 연락한 적이 없는 업체로 보인다. 할 일과 통화 목록이 이 조각을 함께 쓴다.
 */
import { sql, type SQL } from "drizzle-orm";

/** 연락으로 세는 통화다. 결과를 남기지 않고 나간 통화는 연락이 아니다. */
export const contactCall = (call: SQL): SQL => sql`${call}.result is not null`;

/** 연락으로 세는 기록이다. 숨긴 기록과 메모는 연락이 아니고, 통화에 딸린 기록은 그 통화와 같은 연락이라 다시 세지 않는다. */
export const contactNote = (note: SQL): SQL => sql`${note}.retracted_at is null and ${note}.channel <> 'memo' and not exists (
  select 1 from app.operator_call own_call
   where own_call.supplier_party_id = ${note}.supplier_party_id and own_call.operator_note_id = ${note}.operator_note_id
)`;

/**
 * `kind`, `result`, `channel`, `contacted_at`, `principal_id` 한 줄이다. 통화의 시각은 시작한 때다. 결과는 한참 뒤에도 남길 수 있어 끝난 때로 읽으면
 * 연락한 날이 결과를 남긴 날로 밀린다.
 */
export function latestFirmContactSql(supplierPartyId: SQL): SQL {
  return sql`
    select contact.*
      from (
        (select 'call' as kind, call.result, 'phone' as channel, call.started_at as contacted_at, call.principal_id
           from app.operator_call call
          where call.supplier_party_id = ${supplierPartyId} and ${contactCall(sql`call`)}
          order by call.operator_call_id desc
          limit 1)
        union all
        (select 'note' as kind, null as result, note.channel, note.written_at as contacted_at, note.written_by_principal_id as principal_id
           from app.operator_note note
          where note.supplier_party_id = ${supplierPartyId}
            and ${contactNote(sql`note`)}
          order by note.operator_note_id desc
          limit 1)
      ) contact
     order by contact.contacted_at desc, contact.kind
     limit 1`;
}
