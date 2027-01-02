/**
 * @module 책임: 운영자 연락 기록 port를 `app.operator_note`·`app.operator_follow_up_change` 두 추가 전용 표로 읽고, 남기기를 대상 잠금 아래
 * 한 거래로 쓴다(ADR 0094 결정 2·3, #695).
 *
 * 왜 대상마다 advisory 잠금인가: 날 고르기 규칙은 "지금 날"을 읽고 판단한다. 두 운영자가 같은 대상에 동시에 남기면 둘 다 옛 날을 보고 각자
 * 날 변경 줄을 쓸 수 있다. 업체에는 잠글 `app` 행이 없으므로 고객·업체 모두 대상 번호로 거래 범위 advisory 잠금을 잡아 한 줄씩 쓰게 한다.
 * 잠근 뒤의 다음 문장에서 지금 날을 읽는다(같은 문장에서 읽으면 잠금을 기다리기 전 snapshot을 본다, READ COMMITTED).
 */
import { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import type {
  AddOperatorNoteInput,
  AddOperatorNoteResult,
  OperatorNoteBoardRow,
  OperatorNoteChannelRecord,
  OperatorNoteRecord,
  OperatorNoteStore,
  OperatorNoteTarget,
  OperatorRetractedNoteRecord,
} from "../../application/operator-notes";
import { UTC_INSTANT_FORMAT, identifier, instantOf, isUniqueViolation, rows, type AccountDatabase } from "./account-sql";

type NoteRow = Readonly<{
  note_id: string;
  channel: OperatorNoteChannelRecord;
  body: string;
  written_at: string;
  written_by: string;
  follow_up_changed: boolean;
  next_contact_on: string | null;
}>;

type RetractedRow = Readonly<{
  note_id: string;
  channel: OperatorNoteChannelRecord;
  written_at: string;
  written_by: string;
  retracted_at: string;
  retracted_by: string;
}>;

type TargetRow = Readonly<{ workspace_id: string | null; supplier_party_id: string | null }>;

/** 대상 열 조건이다. 두 대상 열 중 하나만 채워지므로 다른 쪽은 보지 않는다. */
function targetCondition(alias: SQL, target: OperatorNoteTarget): SQL {
  return target.kind === "customer"
    ? sql`${alias}.workspace_id = ${target.workspaceId}`
    : sql`${alias}.supplier_party_id = ${target.supplierPartyId}`;
}

function targetExists(target: OperatorNoteTarget): SQL {
  return target.kind === "customer"
    ? sql`exists (select 1 from app.workspace where workspace_id = ${target.workspaceId})`
    : sql`exists (select 1 from core.supplier_party where supplier_party_id = ${target.supplierPartyId})`;
}

function targetOf(row: TargetRow): OperatorNoteTarget {
  if (row.workspace_id !== null) return { kind: "customer", workspaceId: identifier(row.workspace_id) };
  if (row.supplier_party_id !== null) return { kind: "firm", supplierPartyId: identifier(row.supplier_party_id) };
  throw new TypeError("Operator note has no target");
}

function sameTarget(left: OperatorNoteTarget, right: OperatorNoteTarget): boolean {
  return left.kind === "customer" && right.kind === "customer"
    ? left.workspaceId === right.workspaceId
    : left.kind === "firm" && right.kind === "firm" && left.supplierPartyId === right.supplierPartyId;
}

function dateOf(value: string | null): Temporal.PlainDate | null {
  return value === null ? null : Temporal.PlainDate.from(value);
}

function noteOf(row: NoteRow): OperatorNoteRecord {
  return {
    noteId: identifier(row.note_id),
    channel: row.channel,
    body: row.body,
    writtenAt: instantOf(row.written_at),
    writtenByPrincipalId: identifier(row.written_by),
    followUp: row.follow_up_changed ? { changed: true, nextContactOn: dateOf(row.next_contact_on) } : { changed: false },
  };
}

function retractedOf(row: RetractedRow): OperatorRetractedNoteRecord {
  return {
    noteId: identifier(row.note_id),
    channel: row.channel,
    writtenAt: instantOf(row.written_at),
    writtenByPrincipalId: identifier(row.written_by),
    retractedAt: instantOf(row.retracted_at),
    retractedByPrincipalId: identifier(row.retracted_by),
  };
}

/** 지금 다시 연락할 날이다. 대상마다 가장 큰 번호의 변경 줄이 지금 값이고, 줄이 없거나 비어 있으면 잡힌 날이 없다. */
function currentFollowUp(target: OperatorNoteTarget): SQL {
  return sql`(
    select change.next_contact_on::text
      from app.operator_follow_up_change change
     where ${targetCondition(sql`change`, target)}
     order by change.operator_follow_up_change_id desc
     limit 1
  )`;
}

/** 업체 잠금 열쇠다. `영업 안 함` 쓰기도 같은 열쇠로 잡는다 — 켜는 거래와 새 날을 잡는 기록이 줄을 선다(#712). */
export function firmNoteLockKey(supplierPartyId: bigint): string {
  return `operator-note:firm:${supplierPartyId}`;
}

function lockKey(target: OperatorNoteTarget): string {
  return target.kind === "customer" ? `operator-note:customer:${target.workspaceId}` : firmNoteLockKey(target.supplierPartyId);
}

/** 업체의 지금 `영업 안 함`이다. 고객 대상이면 늘 false다. */
function declinedNow(target: OperatorNoteTarget): SQL {
  return target.kind === "customer"
    ? sql`false`
    : sql`coalesce((
        select declined from app.sales_decline_change
         where supplier_party_id = ${target.supplierPartyId}
         order by sales_decline_change_id desc
         limit 1
      ), false)`;
}

const workspaceIdOf = (target: OperatorNoteTarget): bigint | null => target.kind === "customer" ? target.workspaceId : null;
const supplierPartyIdOf = (target: OperatorNoteTarget): bigint | null => target.kind === "firm" ? target.supplierPartyId : null;

/** 대상을 잠근 거래 안에서 기록 한 줄을 남긴다. 통화 메모(ADR 0158)도 여기로 쓴다. */
export async function insertNote(
  transaction: Pick<AccountDatabase, "execute">,
  note: Pick<AddOperatorNoteInput, "target" | "channel" | "body" | "requestId" | "actorPrincipalId"> & { readonly writtenAt: SQL },
): Promise<bigint> {
  const [written] = rows<{ note_id: string }>(await transaction.execute(sql`
    insert into app.operator_note
      (workspace_id, supplier_party_id, channel, body, written_by_principal_id, written_at, request_id)
    values (${workspaceIdOf(note.target)}, ${supplierPartyIdOf(note.target)}, ${note.channel}, ${note.body}, ${note.actorPrincipalId}, ${note.writtenAt},
            ${note.requestId}::uuid)
    returning operator_note_id::text as note_id
  `));
  if (written === undefined) throw new TypeError("Operator note insert returned no row");
  return identifier(written.note_id);
}

/** 대상을 잠근 거래 안에서 다시 연락할 날 변경 한 줄을 남긴다. 지금 날과 같은지는 부르는 쪽이 본다. */
export async function insertFollowUpChange(
  transaction: Pick<AccountDatabase, "execute">,
  change: {
    readonly target: OperatorNoteTarget;
    readonly nextContactOn: { toString(): string } | null;
    readonly noteId: bigint | null;
    readonly actorPrincipalId: bigint;
    readonly changedAt: SQL;
  },
): Promise<void> {
  await transaction.execute(sql`
    insert into app.operator_follow_up_change
      (workspace_id, supplier_party_id, next_contact_on, operator_note_id, changed_by_principal_id, changed_at)
    values (${workspaceIdOf(change.target)}, ${supplierPartyIdOf(change.target)}, ${change.nextContactOn?.toString() ?? null}::date,
            ${change.noteId}::bigint, ${change.actorPrincipalId}, ${change.changedAt})
  `);
}

export class DrizzleOperatorNoteStore implements OperatorNoteStore {
  constructor(private readonly database: AccountDatabase) {}

  async read(target: OperatorNoteTarget, limit: number): Promise<OperatorNoteBoardRow | null> {
    const head = rows<{ found: boolean; next_contact_on: string | null }>(await this.database.execute(sql`
      select ${targetExists(target)} as found, ${currentFollowUp(target)} as next_contact_on
    `))[0];
    if (head === undefined || !head.found) return null;
    const items = rows<NoteRow>(await this.database.execute(sql`
      select note.operator_note_id::text as note_id, note.channel, note.body,
             to_char(note.written_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as written_at,
             note.written_by_principal_id::text as written_by,
             change.operator_follow_up_change_id is not null as follow_up_changed,
             change.next_contact_on::text as next_contact_on
        from app.operator_note note
        left join app.operator_follow_up_change change on change.operator_note_id = note.operator_note_id
       where ${targetCondition(sql`note`, target)}
         and note.retracted_at is null
       order by note.operator_note_id desc
       limit ${limit}
    `));
    const retracted = rows<RetractedRow>(await this.database.execute(sql`
      select note.operator_note_id::text as note_id, note.channel,
             to_char(note.written_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as written_at,
             note.written_by_principal_id::text as written_by,
             to_char(note.retracted_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as retracted_at,
             note.retracted_by_principal_id::text as retracted_by
        from app.operator_note note
       where ${targetCondition(sql`note`, target)}
         and note.retracted_at is not null
       order by note.operator_note_id desc
       limit ${limit}
    `));
    return { items: items.map(noteOf), retracted: retracted.map(retractedOf), nextContactOn: dateOf(head.next_contact_on) };
  }

  async add(input: AddOperatorNoteInput): Promise<AddOperatorNoteResult> {
    try {
      return await this.database.transaction(async (transaction) => {
        await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey(input.target)}, 0))`);
        const existing = rows<TargetRow & { channel: string; body: string }>(await transaction.execute(sql`
          select workspace_id::text as workspace_id, supplier_party_id::text as supplier_party_id, channel, body
            from app.operator_note where request_id = ${input.requestId}::uuid
        `))[0];
        // 같은 요청 번호는 같은 기록의 재전송일 때만 이미 남은 것으로 본다. 글이나 방법이 다르면 고친 내용을 조용히 버리게 되므로 거절한다.
        if (existing !== undefined) {
          const resent = sameTarget(targetOf(existing), input.target) && existing.channel === input.channel && existing.body === input.body;
          return resent ? { kind: "added" } : { kind: "request-conflict" };
        }
        const head = rows<{ found: boolean; next_contact_on: string | null; declined: boolean }>(await transaction.execute(sql`
          select ${targetExists(input.target)} as found, ${currentFollowUp(input.target)} as next_contact_on,
                 ${declinedNow(input.target)} as declined
        `))[0];
        if (head === undefined || !head.found) return { kind: "not-found" };
        // 영업 안 함이 켜진 업체는 날 칸이 닫힌다. 켤 때 날을 비웠으므로 `그대로`·`정하지 않음`만 받는다(spec §3).
        if (head.declined && input.followUp.kind === "set") return { kind: "declined" };

        const current = dateOf(head.next_contact_on);
        const due = current !== null && Temporal.PlainDate.compare(current, input.today) <= 0;
        if (due && input.followUp.kind === "keep") return { kind: "follow-up-required" };
        const next = input.followUp.kind === "keep" ? current : input.followUp.kind === "clear" ? null : input.followUp.on;
        const changed = next === null ? current !== null : current === null || !next.equals(current);

        const noteId = await insertNote(transaction, { ...input, writtenAt: sql`now()` });
        if (changed) {
          await insertFollowUpChange(transaction, {
            target: input.target, nextContactOn: next, noteId, actorPrincipalId: input.actorPrincipalId, changedAt: sql`now()`,
          });
        }
        return { kind: "added" };
      });
    } catch (error) {
      // 같은 요청 번호가 다른 대상의 잠금 아래에서 동시에 들어오면 유일 색인이 둘째를 막는다. 같은 대상이면 잠금이 줄을 세워 위에서 걸러진다.
      if (isUniqueViolation(error)) return { kind: "request-conflict" };
      throw error;
    }
  }

  async retract(noteId: bigint, actorPrincipalId: bigint): Promise<OperatorNoteTarget | null> {
    // 이미 숨겼으면 처음 숨긴 사람·시각을 남겨 둔다.
    await this.database.execute(sql`
      update app.operator_note
         set retracted_at = now(), retracted_by_principal_id = ${actorPrincipalId}
       where operator_note_id = ${noteId} and retracted_at is null
    `);
    const row = rows<TargetRow>(await this.database.execute(sql`
      select workspace_id::text as workspace_id, supplier_party_id::text as supplier_party_id
        from app.operator_note where operator_note_id = ${noteId}
    `))[0];
    return row === undefined ? null : targetOf(row);
  }
}
