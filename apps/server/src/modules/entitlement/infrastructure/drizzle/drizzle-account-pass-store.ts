/**
 * @module 책임: 운영자 이용권 port를 PostgreSQL로 구현한다 — 계정 행을 잠근 한 transaction 안에서 이용권 줄과 변경 기록, 자리 줄을 함께
 * 쓰고, 시각을 UTC canonical 텍스트로 좁혀 읽는다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import type {
  AccountPassEventKindRecord,
  AccountPassEventRecord,
  AccountPassGrantReasonRecord,
  AccountPassHistory,
  AccountPassReader,
  AccountPassStore,
  AccountPassTerminationReasonRecord,
  LockedAccountPasses,
  SeatConflict,
  SeatResolution,
  SeatTarget,
  StoredAccountPass,
  StoredSeat,
} from "../../application/account-pass-store";
import { moveSeatEnds, openSeats, readSeats, resolveSeats, seatConflicts } from "./drizzle-account-pass-seats";
import { recordAccountPassChanged } from "../../../account/infrastructure/drizzle/operator-event-queries";
import { firstBusinessEatFirmName } from "../../../account/infrastructure/drizzle/registered-business-queries";
import type { SeatAssignmentDatabase } from "./drizzle-seat-assignment-store";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { instantOf, rows, utc } from "./market-seat-admin-sql";

/** 판 하나에 싣는 기록 상한이다. 계약의 상한과 같다. 넘는 오래된 기록은 화면의 `더 보기`가 생길 때 쪽을 나눈다. */
const EVENT_LIMIT = 200;

const GRANT_REASONS: readonly AccountPassGrantReasonRecord[] = ["payment", "pilot", "free", "correction"];
const TERMINATION_REASONS: readonly AccountPassTerminationReasonRecord[] = ["refund", "correction", "other"];
const EVENT_KINDS: readonly AccountPassEventKindRecord[] = ["migrated", "granted", "extended", "canceled", "terminated"];

function known<T extends string>(values: readonly T[], value: string, what: string): T {
  const found = values.find((candidate) => candidate === value);
  if (found === undefined) throw new TypeError(`Unknown ${what}: ${value}`);
  return found;
}

function optionalInstant(value: string | null): Temporal.Instant | null {
  return value === null ? null : instantOf(value);
}

function optionalId(value: string | null): bigint | null {
  return value === null ? null : BigInt(value);
}

interface PassRow {
  readonly account_pass_id: string;
  readonly starts_at: string;
  readonly ends_at: string;
  readonly reason: string;
  readonly payer_name: string | null;
  readonly memo: string | null;
  readonly request_id: string | null;
  readonly created_at: string;
  readonly created_by_principal_id: string | null;
  readonly canceled_at: string | null;
}

interface EventRow {
  readonly kind: string;
  readonly account_pass_id: string;
  readonly occurred_at: string;
  readonly actor_principal_id: string | null;
  readonly reason: string | null;
  readonly payer_name: string | null;
  readonly memo: string | null;
  readonly previous_ends_at: string | null;
  readonly next_ends_at: string | null;
}

function passOf(row: PassRow): StoredAccountPass {
  return {
    accountPassId: BigInt(row.account_pass_id),
    startsAt: instantOf(row.starts_at),
    endsAt: instantOf(row.ends_at),
    reason: known(GRANT_REASONS, row.reason, "account pass reason"),
    payerName: row.payer_name,
    memo: row.memo,
    requestId: row.request_id,
    createdAt: instantOf(row.created_at),
    createdByPrincipalId: optionalId(row.created_by_principal_id),
    canceledAt: optionalInstant(row.canceled_at),
  };
}

function eventOf(row: EventRow): AccountPassEventRecord {
  const kind = known(EVENT_KINDS, row.kind, "account pass event kind");
  // 사유 묶음은 기록의 종류가 정한다. DB check가 같은 규칙을 지키지만, 읽을 때도 다른 묶음의 값을 받아들이지 않는다(AGENTS 3).
  const reason = row.reason === null
    ? null
    : kind === "terminated"
      ? known(TERMINATION_REASONS, row.reason, "account pass termination reason")
      : known(GRANT_REASONS, row.reason, "account pass grant reason");
  return {
    kind,
    accountPassId: BigInt(row.account_pass_id),
    occurredAt: instantOf(row.occurred_at),
    actorPrincipalId: optionalId(row.actor_principal_id),
    reason,
    payerName: row.payer_name,
    memo: row.memo,
    previousEndsAt: optionalInstant(row.previous_ends_at),
    nextEndsAt: optionalInstant(row.next_ends_at),
  };
}

async function history(database: SeatAssignmentDatabase, workspaceId: bigint): Promise<AccountPassHistory> {
  const passes = rows<PassRow>(await database.execute(sql`
    select pass.account_pass_id::text as account_pass_id,
           ${utc(sql`pass.starts_at`)} as starts_at, ${utc(sql`pass.ends_at`)} as ends_at,
           pass.reason, pass.payer_name, pass.memo, pass.request_id::text as request_id,
           ${utc(sql`pass.created_at`)} as created_at, pass.created_by_principal_id::text as created_by_principal_id,
           case when pass.canceled_at is null then null else ${utc(sql`pass.canceled_at`)} end as canceled_at
      from app.account_pass pass
     where pass.workspace_id = ${workspaceId}::bigint
     order by pass.starts_at, pass.account_pass_id
  `)).map(passOf);
  const events = rows<EventRow>(await database.execute(sql`
    select event.kind, event.account_pass_id::text as account_pass_id, ${utc(sql`event.occurred_at`)} as occurred_at,
           event.actor_principal_id::text as actor_principal_id, event.reason, event.payer_name, event.memo,
           ${nullableUtc(sql`event.previous_ends_at`)} as previous_ends_at, ${nullableUtc(sql`event.next_ends_at`)} as next_ends_at
      from app.account_pass_event event
     where event.workspace_id = ${workspaceId}::bigint
     order by event.occurred_at desc, event.account_pass_event_id desc
     limit ${EVENT_LIMIT}
  `)).map(eventOf);
  return { workspaceId, passes, events };
}

/**
 * 여러 계정의 이용권 줄과 기록을 두 질의로 읽는다. 운영 고객 목록이 쪽 하나(50줄)의 상태·취소 기한을 이용권 규칙으로 정할 때 쓴다 —
 * 계정마다 따로 읽으면 쪽 하나에 질의가 백 번이다. 기록은 상한 없이 다 읽는다: 취소 기한이 "뒤에 해지가 있었나"를 모든 해지 기록에서 본다.
 */
export async function readAccountPassHistories(
  database: SeatAssignmentDatabase,
  workspaceIds: readonly bigint[],
): Promise<ReadonlyMap<bigint, AccountPassHistory>> {
  const found = new Map<bigint, { passes: StoredAccountPass[]; events: AccountPassEventRecord[] }>();
  if (workspaceIds.length === 0) return new Map();
  for (const id of workspaceIds) found.set(id, { passes: [], events: [] });
  const ids = sql`${bigintArrayLiteral(workspaceIds)}::bigint[]`;
  for (const row of rows<PassRow & { readonly workspace_id: string }>(await database.execute(sql`
    select pass.workspace_id::text as workspace_id, pass.account_pass_id::text as account_pass_id,
           ${utc(sql`pass.starts_at`)} as starts_at, ${utc(sql`pass.ends_at`)} as ends_at,
           pass.reason, pass.payer_name, pass.memo, pass.request_id::text as request_id,
           ${utc(sql`pass.created_at`)} as created_at, pass.created_by_principal_id::text as created_by_principal_id,
           case when pass.canceled_at is null then null else ${utc(sql`pass.canceled_at`)} end as canceled_at
      from app.account_pass pass
     where pass.workspace_id = any(${ids})
     order by pass.workspace_id, pass.starts_at, pass.account_pass_id
  `))) found.get(BigInt(row.workspace_id))?.passes.push(passOf(row));
  for (const row of rows<EventRow & { readonly workspace_id: string }>(await database.execute(sql`
    select event.workspace_id::text as workspace_id, event.kind, event.account_pass_id::text as account_pass_id,
           ${utc(sql`event.occurred_at`)} as occurred_at,
           event.actor_principal_id::text as actor_principal_id, event.reason, event.payer_name, event.memo,
           ${nullableUtc(sql`event.previous_ends_at`)} as previous_ends_at, ${nullableUtc(sql`event.next_ends_at`)} as next_ends_at
      from app.account_pass_event event
     where event.workspace_id = any(${ids})
     order by event.workspace_id, event.occurred_at desc, event.account_pass_event_id desc
  `))) found.get(BigInt(row.workspace_id))?.events.push(eventOf(row));
  return new Map([...found].map(([workspaceId, value]) => [workspaceId, { workspaceId, ...value }]));
}

function nullableUtc(column: SQL): SQL {
  return sql`case when ${column} is null then null else ${utc(column)} end`;
}

function at(instant: Temporal.Instant): SQL {
  return sql`${instant.toString()}::timestamptz`;
}

class DrizzleLockedAccountPasses implements LockedAccountPasses {
  /** 이 거래에서 이 계정의 이용권 줄을 하나라도 바꿨는가. 바꾼 계정만 운영 사건을 남긴다 — 건너뛴 일괄 연장 계정은 일어난 일이 없다. */
  changed = false;

  constructor(
    private readonly transaction: SeatAssignmentDatabase,
    private readonly workspaceId: bigint,
    readonly history: AccountPassHistory,
    readonly seats: readonly StoredSeat[],
  ) {}

  resolveSeats(targets: readonly SeatTarget[]): Promise<SeatResolution> {
    return resolveSeats(this.transaction, targets);
  }

  seatConflicts(input: Parameters<LockedAccountPasses["seatConflicts"]>[0]): Promise<readonly SeatConflict[]> {
    return seatConflicts(this.transaction, input);
  }

  openSeats(input: Parameters<LockedAccountPasses["openSeats"]>[0]): Promise<void> {
    return openSeats(this.transaction, this.workspaceId, input);
  }

  moveSeatEnds(input: Parameters<LockedAccountPasses["moveSeatEnds"]>[0]): Promise<void> {
    return moveSeatEnds(this.transaction, this.workspaceId, this.seats, input);
  }

  async insert(input: Parameters<LockedAccountPasses["insert"]>[0]): Promise<void> {
    this.changed = true;
    const [row] = rows<{ readonly account_pass_id: string }>(await this.transaction.execute(sql`
      insert into app.account_pass
        (workspace_id, starts_at, ends_at, reason, payer_name, memo, request_id, created_by_principal_id, created_at)
      values (${this.workspaceId}::bigint, ${at(input.startsAt)}, ${at(input.endsAt)}, ${input.reason}, ${input.payerName}, ${input.memo},
              ${input.requestId}::uuid, ${input.actor.principalId}::bigint, ${at(input.actor.at)})
      returning account_pass_id::text as account_pass_id
    `));
    await this.record({
      accountPassId: BigInt(row!.account_pass_id),
      kind: input.kind,
      actor: input.actor,
      reason: input.reason,
      payerName: input.payerName,
      memo: input.memo,
      previousEndsAt: null,
      nextEndsAt: input.endsAt,
      requestId: input.requestId,
    });
  }

  async cancel(input: Parameters<LockedAccountPasses["cancel"]>[0]): Promise<void> {
    this.changed = true;
    await this.transaction.execute(sql`
      update app.account_pass
         set canceled_at = ${at(input.actor.at)}, canceled_by_principal_id = ${input.actor.principalId}::bigint
       where account_pass_id = ${input.accountPassId}::bigint and workspace_id = ${this.workspaceId}::bigint and canceled_at is null
    `);
    await this.record({
      accountPassId: input.accountPassId,
      kind: "canceled",
      actor: input.actor,
      reason: null,
      payerName: null,
      memo: null,
      previousEndsAt: null,
      nextEndsAt: null,
      requestId: null,
    });
  }

  async terminate(input: Parameters<LockedAccountPasses["terminate"]>[0]): Promise<void> {
    for (const change of input.changes) {
      this.changed = true;
      await this.transaction.execute(sql`
        update app.account_pass set ends_at = ${at(change.nextEndsAt)}
         where account_pass_id = ${change.accountPassId}::bigint and workspace_id = ${this.workspaceId}::bigint
      `);
      await this.record({
        accountPassId: change.accountPassId,
        kind: "terminated",
        actor: input.actor,
        reason: input.reason,
        payerName: null,
        memo: input.memo,
        previousEndsAt: change.previousEndsAt,
        nextEndsAt: change.nextEndsAt,
        requestId: null,
      });
    }
  }

  private async record(input: {
    readonly accountPassId: bigint;
    readonly kind: AccountPassEventKindRecord;
    readonly actor: { readonly principalId: bigint; readonly at: Temporal.Instant };
    readonly reason: string | null;
    readonly payerName: string | null;
    readonly memo: string | null;
    readonly previousEndsAt: Temporal.Instant | null;
    readonly nextEndsAt: Temporal.Instant | null;
    readonly requestId: string | null;
  }): Promise<void> {
    await this.transaction.execute(sql`
      insert into app.account_pass_event
        (account_pass_id, workspace_id, kind, occurred_at, actor_principal_id, reason, payer_name, memo, previous_ends_at, next_ends_at, request_id)
      values (${input.accountPassId}::bigint, ${this.workspaceId}::bigint, ${input.kind}, ${at(input.actor.at)}, ${input.actor.principalId}::bigint,
              ${input.reason}, ${input.payerName}, ${input.memo},
              ${input.previousEndsAt === null ? null : input.previousEndsAt.toString()}::timestamptz,
              ${input.nextEndsAt === null ? null : input.nextEndsAt.toString()}::timestamptz, ${input.requestId}::uuid)
    `);
  }
}

export class DrizzleAccountPassStore implements AccountPassStore, AccountPassReader {
  constructor(private readonly database: SeatAssignmentDatabase) {}

  async holdsActivePass(input: { readonly workspaceId: bigint; readonly at: Temporal.Instant }): Promise<boolean> {
    // 반열림 `[시작, 끝)`이다. 판정 교체 뒤 값 경로가 요청마다 묻는 조회라 `(workspace_id, ends_at)` 색인 하나로 끝난다.
    const [row] = rows<{ readonly found: number }>(await this.database.execute(sql`
      select 1 as found from app.account_pass
       where workspace_id = ${input.workspaceId}::bigint and canceled_at is null
         and starts_at <= ${at(input.at)} and ends_at > ${at(input.at)}
       limit 1
    `));
    return row !== undefined;
  }

  async read(workspaceId: bigint): Promise<AccountPassHistory | null> {
    const [found] = rows<{ readonly found: number }>(await this.database.execute(sql`
      select 1 as found from app.workspace where workspace_id = ${workspaceId}::bigint
    `));
    return found === undefined ? null : history(this.database, workspaceId);
  }

  async readSeats(workspaceId: bigint): Promise<readonly StoredSeat[] | null> {
    const [found] = rows<{ readonly found: number }>(await this.database.execute(sql`
      select 1 as found from app.workspace where workspace_id = ${workspaceId}::bigint
    `));
    return found === undefined ? null : readSeats(this.database, workspaceId);
  }

  seatConflicts(input: Parameters<AccountPassStore["seatConflicts"]>[0]): Promise<readonly SeatConflict[]> {
    return seatConflicts(this.database, input);
  }

  async change<A>(
    workspaceIds: readonly bigint[],
    work: (locked: ReadonlyMap<bigint, LockedAccountPasses>) => Promise<A>,
  ): Promise<A> {
    return this.database.transaction(async (transaction) => {
      // 번호 순으로 잠가야 계정이 겹치는 두 일괄 연장이 서로를 기다리며 멈추지 않는다.
      const ordered = [...workspaceIds].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
      const locked = new Map<bigint, DrizzleLockedAccountPasses>();
      for (const workspaceId of ordered) {
        const [found] = rows<{ readonly found: number }>(await transaction.execute(sql`
          select 1 as found from app.workspace where workspace_id = ${workspaceId}::bigint for update
        `));
        if (found === undefined) continue;
        locked.set(workspaceId, new DrizzleLockedAccountPasses(
          transaction, workspaceId, await history(transaction, workspaceId), await readSeats(transaction, workspaceId),
        ));
      }
      const result = await work(locked);
      // 운영 사건은 같은 거래 안에서, 그 계정의 이용권 줄을 다 바꾼 뒤에 남긴다(ADR 0089 결정 10). 담는 끝이 이 거래의 최종 상태여야 만료 알림이
      // 맞는 날을 말하고, 거래가 되감기면 사건도 함께 사라진다. 보내기는 감시의 몫이라 서버는 줄만 쓴다(AGENTS 9).
      for (const [workspaceId, passes] of locked) {
        if (!passes.changed) continue;
        await recordAccountPassChanged(transaction, workspaceId, await firstBusinessEatFirmName(transaction, workspaceId));
      }
      return result;
    });
  }
}
