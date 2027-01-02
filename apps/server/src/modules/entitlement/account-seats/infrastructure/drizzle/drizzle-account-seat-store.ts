/** @module 책임: 운영자 계정 자리 port를 `app.account_seat` 읽기와 쓰기로 구현한다(ADR 0152 결정 2). */
import { AUCTION_ITEM_ATOMS, CODE_SCHEME_NAMES, type AuctionItemAtom } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { isCustomerOrAskingTrial } from "../../../../../platform/database/customer-workspace";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../../../procurement/application/auction-reader";
import { instantOf, rows, utc } from "../../../infrastructure/drizzle/market-seat-admin-sql";
import type { AccountSeatChangeRecord, AccountSeatRecord, AccountSeatStore } from "../../application/account-seat-store";

interface SeatRow {
  readonly account_seat_id: string;
  readonly workspace_id: string;
  readonly area_code_value_id: string;
  readonly area_code: string;
  readonly area_scheme: string;
  readonly area_label: string | null;
  readonly item_scheme: string;
  readonly item_code: string;
  readonly at: string;
  readonly principal_id: string;
}

function database(transaction: TransactionHandle): { execute(query: SQL): Promise<unknown> } {
  return transactionDatabase(transaction) as { execute(query: SQL): Promise<unknown> };
}

function areaOf(row: SeatRow): CodeReferenceRecord {
  return { codeValueId: BigInt(row.area_code_value_id), code: row.area_code, scheme: row.area_scheme, label: row.area_label };
}

/** 품목 칸에 다른 체계의 값이 들어 있으면 데이터 결함이다. 다른 품목으로 읽지 않고 실패한다(AGENTS 3). */
function itemOf(row: SeatRow): AuctionItemAtom {
  const atom = AUCTION_ITEM_ATOMS.find((candidate) => candidate === row.item_code);
  if (row.item_scheme !== CODE_SCHEME_NAMES.auctionItem || atom === undefined) {
    throw new TypeError(`Account seat item is not an auction item: ${row.item_scheme}/${row.item_code}`);
  }
  return atom;
}

/** 자리 줄의 지역, 품목 이름을 붙이는 join이다. 품목은 코드 순이 아니라 화면이 그리는 순서로 놓아야 해서 정렬 값을 함께 둔다. */
const seatColumns = sql`
  seat.workspace_id::text as workspace_id,
  seat.account_seat_id::text as account_seat_id,
  area.code_value_id::text as area_code_value_id, area.code as area_code, area_scheme.namespace as area_scheme,
  (select observation.label from core.code_label_observation observation
    where observation.code_value_id = area.code_value_id
    order by observation.observed_at desc, observation.code_label_observation_id desc limit 1) as area_label,
  item_scheme.namespace as item_scheme, item.code as item_code`;
const seatCodes = sql`
  join core.code_value area on area.code_value_id = seat.region_code_value_id
  join core.code_scheme area_scheme on area_scheme.code_scheme_id = area.code_scheme_id
  join core.code_value item on item.code_value_id = seat.item_code_value_id
  join core.code_scheme item_scheme on item_scheme.code_scheme_id = item.code_scheme_id`;
const itemOrder = sql`array_position(array[${sql.join(AUCTION_ITEM_ATOMS.map((atom) => sql`${atom}`), sql`, `)}]::text[], item.code::text)`;

export class DrizzleAccountSeatStore implements AccountSeatStore {
  async accountExists(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean> {
    return rows(await database(transaction).execute(sql`
      select 1 from app.workspace where workspace_id = ${workspaceId}::bigint and kind <> 'probe'
    `)).length > 0;
  }

  async current(transaction: TransactionHandle, askedBy: bigint | null): Promise<readonly AccountSeatRecord[]> {
    return rows<SeatRow>(await database(transaction).execute(sql`
      select ${seatColumns}, ${utc(sql`seat.added_at`)} as at, seat.added_by_principal_id::text as principal_id
        from app.account_seat seat ${seatCodes}
       where seat.removed_at is null and ${isCustomerOrAskingTrial(sql`seat.workspace_id`, askedBy)}
       order by area.code, ${itemOrder}, seat.account_seat_id
    `)).map((row) => ({
      accountSeatId: BigInt(row.account_seat_id),
      workspaceId: BigInt(row.workspace_id),
      area: areaOf(row),
      item: itemOf(row),
      addedAt: instantOf(row.at),
      addedByPrincipalId: BigInt(row.principal_id),
    }));
  }

  async changes(transaction: TransactionHandle, workspaceId: bigint, limit: number): Promise<readonly AccountSeatChangeRecord[]> {
    // 한 줄이 넣은 일과 뺀 일 둘을 담는다. 같은 때면 뺀 일이 나중이다.
    return rows<SeatRow & { readonly kind: "added" | "removed" }>(await database(transaction).execute(sql`
      select ${seatColumns}, change.kind, ${utc(sql`change.changed_at`)} as at, change.principal_id::text as principal_id
        from app.account_seat seat ${seatCodes}
        cross join lateral (values
          ('added', seat.added_at, seat.added_by_principal_id),
          ('removed', seat.removed_at, seat.removed_by_principal_id)
        ) change(kind, changed_at, principal_id)
       where seat.workspace_id = ${workspaceId}::bigint and change.changed_at is not null
       order by change.changed_at desc, change.kind desc, seat.account_seat_id desc
       limit ${limit}
    `)).map((row) => ({
      kind: row.kind,
      area: areaOf(row),
      item: itemOf(row),
      changedAt: instantOf(row.at),
      actorPrincipalId: BigInt(row.principal_id),
    }));
  }

  async add(transaction: TransactionHandle, input: Parameters<AccountSeatStore["add"]>[1]): Promise<void> {
    const db = database(transaction);
    const items = rows<{ code_value_id: string }>(await db.execute(sql`
      select item.code_value_id::text as code_value_id
        from core.code_value item join core.code_scheme scheme on scheme.code_scheme_id = item.code_scheme_id
       where scheme.namespace = ${CODE_SCHEME_NAMES.auctionItem}
         and item.code in (${sql.join(input.items.map((item) => sql`${item}`), sql`, `)})
    `)).map((row) => BigInt(row.code_value_id));
    // 품목 코드는 마이그레이션 실행이 시드로 심는다. 하나라도 없으면 고른 자리 일부만 넣고도 성공으로 보이므로 멈춘다.
    if (items.length !== new Set(input.items).size) throw new TypeError("Auction item code values are missing");
    // 두 운영자가 같은 계정을 같은 자리에 함께 넣으면 부분 unique 색인이 뒤의 것을 건너뛰게 한다. 계정 행을 잠그지 않는 까닭이다. 늘 id 순으로 넣어야
    // 여러 자리를 함께 넣는 두 요청이 서로를 기다리며 멈추지 않는다.
    await db.execute(sql`
      insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
      select ${input.workspaceId}::bigint, area.id, item.id, ${input.at.toString()}::timestamptz, ${input.actorPrincipalId}::bigint
        from unnest(${bigintArrayLiteral([...new Set(input.areaCodeValueIds)])}::bigint[]) as area(id)
        cross join unnest(${bigintArrayLiteral(items)}::bigint[]) as item(id)
       order by area.id, item.id
      on conflict (region_code_value_id, item_code_value_id, workspace_id) where removed_at is null do nothing
    `);
  }

  async remove(transaction: TransactionHandle, input: Parameters<AccountSeatStore["remove"]>[1]): Promise<boolean> {
    // 서버마다 시계가 조금 달라도 뺀 때가 넣은 때보다 이르게 남지 않게 한다.
    return rows(await database(transaction).execute(sql`
      update app.account_seat
         set removed_at = coalesce(removed_at, greatest(${input.at.toString()}::timestamptz, added_at)),
             removed_by_principal_id = coalesce(removed_by_principal_id, ${input.actorPrincipalId}::bigint)
       where account_seat_id = ${input.accountSeatId}::bigint and workspace_id = ${input.workspaceId}::bigint
      returning 1
    `)).length > 0;
  }
}
