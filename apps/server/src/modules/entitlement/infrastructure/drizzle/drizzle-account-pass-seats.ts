/**
 * @module 책임: 이용권 transaction 안에서 계정의 자리 줄을 읽고·확인하고·쓰는 SQL과, 겹침 금지 제약 위반을 경합 실패로 바꾸는 규칙을
 * 소유한다(ADR 0116 결정 1·2·4).
 *
 * 새 줄은 `active`만 쓰고 `seat_business_claim`은 쓰지 않는다(ADR 0116 결정 4). 모든 자리 변경은 `market_seat_event`에 남긴다.
 */
import { sql, type SQL } from "drizzle-orm";
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import {
  SeatTakenInRace,
  type AccountPassActor,
  type LockedAccountPasses,
  type ResolvedSeat,
  type SeatConflict,
  type SeatItemRecord,
  type SeatResolution,
  type SeatTarget,
  type StoredSeat,
} from "../../application/account-pass-store";
import { firstBusinessEatFirmName } from "../../../account/infrastructure/drizzle/registered-business-queries";
import type { SeatAssignmentDatabase } from "./drizzle-seat-assignment-store";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { MAIN_ITEM_RESTRICTION_SCHEME, NO_MAIN_ITEM_RESTRICTION_CODE, instantOf, itemOf, rows, utc } from "./market-seat-admin-sql";

const EXCLUSION_VIOLATION = "23P01";
const SEAT_OVERLAP_CONSTRAINT = "market_seat_no_overlap";

function at(instant: Temporal.Instant): SQL {
  return sql`${instant.toString()}::timestamptz`;
}

/** Drizzle은 driver 오류를 감싸므로 원인 사슬을 따라가 제약 이름을 찾는다. 자리 겹침만 경합으로 바꾸고 나머지는 그대로 던진다. */
function isSeatOverlap(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    const candidate = current as { code?: unknown; constraint_name?: unknown; constraint?: unknown; cause?: unknown };
    if (candidate.code === EXCLUSION_VIOLATION) return (candidate.constraint_name ?? candidate.constraint) === SEAT_OVERLAP_CONSTRAINT;
    current = candidate.cause;
  }
  return false;
}

async function guarded<A>(attempt: SeatTakenInRace["attempt"], write: () => Promise<A>): Promise<A> {
  try {
    return await write();
  } catch (error) {
    if (isSeatOverlap(error)) throw new SeatTakenInRace(attempt, error);
    throw error;
  }
}

interface SeatRow {
  readonly market_seat_id: string;
  readonly region_code_value_id: string;
  readonly region_code: string;
  readonly region_label: string | null;
  readonly item_code_value_id: string;
  readonly item_scheme: string;
  readonly item_code: string;
  readonly starts_at: string;
  readonly ends_at: string;
}

/** 계정 하나의 자리 줄이다(끝난 줄·빈 기간 포함, 시작이 이른 것부터). 지역 이름은 그 code value의 가장 새 관측이다. */
export async function readSeats(database: SeatAssignmentDatabase, workspaceId: bigint): Promise<readonly StoredSeat[]> {
  return rows<SeatRow>(await database.execute(sql`
    select seat.market_seat_id::text as market_seat_id,
           seat.region_code_value_id::text as region_code_value_id,
           region.code as region_code,
           (select observation.label
              from core.code_label_observation observation
             where observation.code_value_id = region.code_value_id
             order by observation.observed_at desc, observation.code_label_observation_id desc
             limit 1) as region_label,
           seat.item_code_value_id::text as item_code_value_id,
           item_scheme.namespace as item_scheme,
           item.code as item_code,
           ${utc(sql`seat.starts_at`)} as starts_at,
           ${utc(sql`seat.ends_at`)} as ends_at
      from app.market_seat seat
      join core.code_value region on region.code_value_id = seat.region_code_value_id
      join core.code_value item on item.code_value_id = seat.item_code_value_id
      join core.code_scheme item_scheme on item_scheme.code_scheme_id = item.code_scheme_id
     where seat.workspace_id = ${workspaceId}::bigint
     order by seat.starts_at, seat.market_seat_id
  `)).map((row) => ({
    marketSeatId: BigInt(row.market_seat_id),
    regionCodeValueId: BigInt(row.region_code_value_id),
    region: { code: row.region_code, label: row.region_label },
    itemCodeValueId: BigInt(row.item_code_value_id),
    item: itemOf(row.item_scheme, row.item_code),
    startsAt: instantOf(row.starts_at),
    endsAt: instantOf(row.ends_at),
  }));
}

/**
 * 지역이 eaT 참가제한지역 체계의 값인지, 품목 의미가 관측된 code value로 있는지 확인한다. 품목은 의미로 받아 서버가 체계를 정한다 — 다른
 * 체계의 값이 품목 칸에 앉지 못하게 한다(AGENTS 6).
 */
export async function resolveSeats(database: SeatAssignmentDatabase, targets: readonly SeatTarget[]): Promise<SeatResolution> {
  const seats: ResolvedSeat[] = [];
  for (const target of targets) {
    const [region] = rows<{ readonly found: number }>(await database.execute(sql`
      select 1 as found
        from core.code_value value
        join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
       where value.code_value_id = ${target.regionCodeValueId}::bigint and scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
    `));
    if (region === undefined) return { kind: "region-not-eligibility-area", regionCodeValueId: target.regionCodeValueId };
    const itemCodeValueId = await itemCodeValue(database, target.item);
    if (itemCodeValueId === null) return { kind: "item-not-observed", item: target.item };
    seats.push({ regionCodeValueId: target.regionCodeValueId, item: target.item, itemCodeValueId });
  }
  return { kind: "resolved", seats };
}

async function itemCodeValue(database: SeatAssignmentDatabase, item: SeatItemRecord): Promise<bigint | null> {
  const [namespace, code] = item.kind === "atom"
    ? [CODE_SCHEME_NAMES.auctionItem, item.atom]
    : [MAIN_ITEM_RESTRICTION_SCHEME, NO_MAIN_ITEM_RESTRICTION_CODE];
  const [row] = rows<{ readonly code_value_id: string }>(await database.execute(sql`
    select value.code_value_id::text as code_value_id
      from core.code_value value
      join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
     where scheme.namespace = ${namespace} and value.code = ${code}
  `));
  return row === undefined ? null : BigInt(row.code_value_id);
}

/**
 * 그 자리를 기간 `[startsAt, endsAt)`에 가진 줄과 주인이다. 판정은 겹침 금지 제약과 같은 식(지역 =, 품목 =, `tstzrange` &&)이라 미리 읽은
 * 답과 제약의 답이 어긋나지 않는다. `(region_code_value_id, item_code_value_id, ends_at)` 색인으로 찾는다.
 */
export async function seatConflicts(
  database: SeatAssignmentDatabase,
  input: SeatTakenInRace["attempt"],
): Promise<readonly SeatConflict[]> {
  const conflicts: SeatConflict[] = [];
  for (const seat of input.seats) {
    const found = rows<{ readonly workspace_id: string; readonly operator_name: string | null; readonly ends_at: string; readonly region_label: string | null }>(await database.execute(sql`
      select other.workspace_id::text as workspace_id, workspace.operator_name, ${utc(sql`other.ends_at`)} as ends_at,
             (select observation.label
                from core.code_label_observation observation
               where observation.code_value_id = other.region_code_value_id
               order by observation.observed_at desc, observation.code_label_observation_id desc
               limit 1) as region_label
        from app.market_seat other
        join app.workspace workspace on workspace.workspace_id = other.workspace_id
       where other.region_code_value_id = ${seat.regionCodeValueId}::bigint
         and other.item_code_value_id = ${seat.itemCodeValueId}::bigint
         and other.ends_at > ${at(input.startsAt)}
         and tstzrange(other.starts_at, other.ends_at) && tstzrange(${at(input.startsAt)}, ${at(input.endsAt)})
         and not (other.market_seat_id = any(${bigintArrayLiteral(input.except)}::bigint[]))
       order by other.ends_at desc, other.market_seat_id
    `));
    for (const row of found) {
      const workspaceId = BigInt(row.workspace_id);
      // 운영 고객 이름 규칙(admin-area §3.1)의 ①과 ②의 대표 상호까지다. 둘 다 없으면 화면이 `이름 없음`으로 부른다.
      const name = row.operator_name ?? await firstBusinessEatFirmName(database, workspaceId);
      conflicts.push({ seat, regionLabel: row.region_label, holder: { workspaceId, name }, holderEndsAt: instantOf(row.ends_at) });
    }
  }
  return conflicts;
}

async function record(
  transaction: SeatAssignmentDatabase,
  input: {
    readonly marketSeatId: bigint;
    readonly kind: "activated" | "extended" | "revoked" | "corrected";
    readonly actor: AccountPassActor;
    readonly reason: string;
    readonly memo: string | null;
    readonly previousEndsAt: Temporal.Instant | null;
    readonly nextEndsAt: Temporal.Instant;
  },
): Promise<void> {
  await transaction.execute(sql`
    insert into app.market_seat_event
      (market_seat_id, kind, occurred_at, actor_principal_id, reason_code, memo, previous_ends_at, next_ends_at)
    values (${input.marketSeatId}::bigint, ${input.kind}, ${at(input.actor.at)}, ${input.actor.principalId}::bigint, ${input.reason},
            ${input.memo}, ${input.previousEndsAt?.toString() ?? null}::timestamptz, ${at(input.nextEndsAt)})
  `);
}

export async function openSeats(
  transaction: SeatAssignmentDatabase,
  workspaceId: bigint,
  input: Parameters<LockedAccountPasses["openSeats"]>[0],
): Promise<void> {
  // 경합으로 지면 고른 자리 전부를 다시 읽어 걸린 자리 전부를 알린다(ADR 0116 결정 2).
  const attempt = { seats: input.seats, startsAt: input.startsAt, endsAt: input.endsAt, except: [] };
  for (const seat of input.seats) {
    const [row] = rows<{ readonly market_seat_id: string }>(await guarded(attempt, () => transaction.execute(sql`
      insert into app.market_seat
        (workspace_id, region_code_value_id, item_code_value_id, state, starts_at, ends_at, priority_started_at)
      values (${workspaceId}::bigint, ${seat.regionCodeValueId}::bigint, ${seat.itemCodeValueId}::bigint, 'active',
              ${at(input.startsAt)}, ${at(input.endsAt)}, ${at(input.startsAt)})
      returning market_seat_id::text as market_seat_id
    `)));
    await record(transaction, {
      marketSeatId: BigInt(row!.market_seat_id),
      kind: "activated",
      actor: input.actor,
      reason: input.reason,
      memo: input.memo,
      previousEndsAt: null,
      nextEndsAt: input.endsAt,
    });
  }
}

export async function moveSeatEnds(
  transaction: SeatAssignmentDatabase,
  workspaceId: bigint,
  seats: readonly StoredSeat[],
  input: Parameters<LockedAccountPasses["moveSeatEnds"]>[0],
): Promise<void> {
  for (const change of input.changes) {
    const seat = seats.find((candidate) => candidate.marketSeatId === change.marketSeatId);
    if (seat === undefined) throw new TypeError("Seat change points outside the locked workspace");
    const attempt = { seats: [seat], startsAt: change.previousEndsAt, endsAt: change.nextEndsAt, except: [seat.marketSeatId] };
    await guarded(attempt, () => transaction.execute(sql`
      update app.market_seat set ends_at = ${at(change.nextEndsAt)}
       where market_seat_id = ${change.marketSeatId}::bigint and workspace_id = ${workspaceId}::bigint
    `));
    await record(transaction, {
      marketSeatId: change.marketSeatId,
      kind: input.kind,
      actor: input.actor,
      reason: input.reason,
      memo: input.memo,
      previousEndsAt: change.previousEndsAt,
      nextEndsAt: change.nextEndsAt,
    });
  }
}
