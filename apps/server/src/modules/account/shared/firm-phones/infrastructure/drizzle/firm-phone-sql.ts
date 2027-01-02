/**
 * @module 책임: 출처별 전화번호 칸(`app.operator_firm_phone_source`)을 읽고, 적고, 고르고, 비우는 SQL을 소유한다(ADR 0160).
 *
 * 번호 화면과 통화 결과가 같은 표를 바꾼다. 쓰기 규칙이 두 곳에 있으면 한쪽만 고쳤을 때 거절한 업체의 번호가 남는다. 부르는 쪽은 업체를 `firmNoteLockKey`로
 * 잠근 거래 안에서 부른다.
 *
 * 옛 표(`app.operator_firm_phone`)는 한 배포 동안 남아 있다. 여기서 지운 번호는 옛 표에서도 지운다. 그대로 두면 다음 배포가 그 번호를 다시 옮긴다.
 */
import {
  operatorFirmPhoneClearedReasonSchema,
  operatorFirmPhoneSourceKindSchema,
  operatorFirmPhoneSourceSchema,
  type OperatorFirmPhoneSource,
  type OperatorFirmPhoneSourceKind,
} from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { kstDate } from "../../../../../procurement/domain/kst-day";
import { at, instantOf, rows, UTC_INSTANT_FORMAT, type AccountDatabase } from "../../../../infrastructure/drizzle/account-sql";
import { isFetchedSource, type FirmPhoneEntry } from "../../domain/firm-phone";

type Executor = Pick<AccountDatabase, "execute">;

interface FirmPhoneWrite {
  readonly supplierPartyId: bigint;
  /** 쓰는 시각의 식이다. 업체 한 곳의 옛 operation은 DB의 지금을, 나머지는 use case의 시각을 준다. */
  readonly at: SQL;
}

interface EntryRow {
  readonly source: string | null;
  readonly source_text: string | null;
  readonly phone_number: string | null;
  readonly cleared_reason: string | null;
  readonly confirmed_on: string | null;
  readonly chosen: boolean;
  readonly updated_at: string;
}

const SOURCE_ORDER = operatorFirmPhoneSourceKindSchema.options;

export const firmPhoneSourceOf = (kind: string, text: string | null): OperatorFirmPhoneSource =>
  operatorFirmPhoneSourceSchema.parse({ kind, ...text === null ? {} : { text } });

function entryOf(row: EntryRow & { readonly source: string }): FirmPhoneEntry {
  const common = { source: firmPhoneSourceOf(row.source, row.source_text), updatedAt: instantOf(row.updated_at) };
  if (row.phone_number === null) return { state: "cleared", reason: operatorFirmPhoneClearedReasonSchema.parse(row.cleared_reason), ...common };
  return {
    state: "saved",
    phoneNumber: row.phone_number,
    confirmedOn: row.confirmed_on === null ? null : kstDate(row.confirmed_on),
    chosen: row.chosen,
    ...common,
  };
}

/** 업체마다 많아야 한 줄이다. */
export const joinChosenFirmPhone = (supplierPartyId: SQL): SQL => sql`
  left join app.operator_firm_phone_source phone on phone.supplier_party_id = ${supplierPartyId} and phone.chosen_at is not null`;

/** 번호를 지운 칸은 번호가 비어 있어 세지 않는다. */
export async function readFirmPhoneHolders(database: Executor): Promise<readonly bigint[]> {
  const found = rows<{ supplier_party_id: string }>(await database.execute(sql`
    select distinct supplier_party_id::text as supplier_party_id
      from app.operator_firm_phone_source
     where phone_number is not null
  `));
  return found.map((row) => BigInt(row.supplier_party_id));
}

/** 업체가 없으면 null이다. */
export async function readFirmPhones(database: Executor, supplierPartyId: bigint): Promise<readonly FirmPhoneEntry[] | null> {
  const found = rows<EntryRow>(await database.execute(sql`
    select phone.source, phone.source_text, phone.phone_number, phone.cleared_reason, phone.confirmed_on::text as confirmed_on,
           phone.chosen_at is not null as chosen, to_char(phone.updated_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as updated_at
      from core.supplier_party party
      left join app.operator_firm_phone_source phone on phone.supplier_party_id = party.supplier_party_id
     where party.supplier_party_id = ${supplierPartyId}::bigint
  `));
  if (found.length === 0) return null;
  return found
    .filter((row): row is EntryRow & { readonly source: string } => row.source !== null)
    .map(entryOf)
    .sort((left, right) => SOURCE_ORDER.indexOf(left.source.kind) - SOURCE_ORDER.indexOf(right.source.kind));
}

/** 지웠던 칸에도 적는다. 그 칸을 전화에 쓰고 있었으면 새 번호를 쓴다. 확인한 날은 적은 날(KST)이다. */
export async function saveFirmPhone(
  database: Executor,
  input: FirmPhoneWrite & { readonly phoneNumber: string; readonly source: OperatorFirmPhoneSource; readonly principalId: bigint },
): Promise<void> {
  await database.execute(sql`
    insert into app.operator_firm_phone_source as phone
      (supplier_party_id, source, source_text, phone_number, confirmed_on, saved_by_principal_id, updated_at)
    values (${input.supplierPartyId}::bigint, ${input.source.kind}, ${input.source.kind === "other" ? input.source.text : null}::text, ${input.phoneNumber},
            (${input.at} at time zone 'Asia/Seoul')::date, ${input.principalId}::bigint, ${input.at})
    on conflict (supplier_party_id, source) do update
      set source_text = excluded.source_text,
          phone_number = excluded.phone_number,
          cleared_reason = null,
          confirmed_on = excluded.confirmed_on,
          saved_by_principal_id = excluded.saved_by_principal_id,
          -- 같은 번호를 다시 확인했으면 번호를 적은 시각은 그대로다. 통화 결과가 시작할 때 있던 번호인지를 이 시각으로 정한다(ADR 0158).
          updated_at = case when phone.phone_number = excluded.phone_number then phone.updated_at else excluded.updated_at end
  `);
}

/** 번호가 있는 칸을 고른다. 부르는 쪽이 번호가 있는지 먼저 본다. */
export async function chooseFirmPhone(
  database: Executor,
  input: FirmPhoneWrite & { readonly source: OperatorFirmPhoneSourceKind },
): Promise<void> {
  // 한 문장으로 바꾸면 고른 번호가 하나라는 unique 색인에 줄을 고치는 차례에 따라 걸린다.
  await database.execute(sql`
    update app.operator_firm_phone_source set chosen_at = null
     where supplier_party_id = ${input.supplierPartyId}::bigint and source <> ${input.source} and chosen_at is not null
  `);
  await database.execute(sql`
    update app.operator_firm_phone_source set chosen_at = ${input.at}
     where supplier_party_id = ${input.supplierPartyId}::bigint and source = ${input.source} and chosen_at is null
  `);
}

/** 운영자가 칸의 번호를 지운다. 서버가 가져오는 출처는 지웠다는 표시를 남긴다. */
export async function removeFirmPhone(
  database: Executor,
  input: FirmPhoneWrite & { readonly source: OperatorFirmPhoneSourceKind },
): Promise<void> {
  if (isFetchedSource(input.source)) {
    await emptyEntries(database, input, "removed", sql`source = ${input.source}`);
  } else {
    await database.execute(sql`
      delete from app.operator_firm_phone_source
       where supplier_party_id = ${input.supplierPartyId}::bigint and source = ${input.source} and phone_number is not null
    `);
  }
  await database.execute(sql`
    delete from app.operator_firm_phone where supplier_party_id = ${input.supplierPartyId}::bigint and coalesce(source, 'other') = ${input.source}
  `);
}

/**
 * 통화해 보니 틀린 번호다. 통화를 시작할 때 있던 번호일 때만 비운다. 통화하는 사이 그 칸에 새로 적은 번호는 남긴다. 다른 출처에 적힌 같은 번호도 틀린
 * 번호이므로 함께 비운다. `source`는 전화를 건 칸이고, 칸을 적지 않은 통화는 지금 고른 칸으로 본다.
 */
export async function clearWrongFirmPhone(
  database: Executor,
  input: FirmPhoneWrite & { readonly source: OperatorFirmPhoneSourceKind | null; readonly startedAt: Temporal.Instant },
): Promise<void> {
  const [dialled] = rows<{ phone_number: string }>(await database.execute(sql`
    select phone_number from app.operator_firm_phone_source
     where supplier_party_id = ${input.supplierPartyId}::bigint and phone_number is not null and updated_at <= ${at(input.startedAt)}
       and ${input.source === null ? sql`chosen_at is not null` : sql`source = ${input.source}`}
  `));
  if (dialled === undefined) return;
  await emptyEntries(database, input, "wrong-number", sql`phone_number = ${dialled.phone_number}`);
  await database.execute(sql`
    delete from app.operator_firm_phone where supplier_party_id = ${input.supplierPartyId}::bigint and phone_number = ${dialled.phone_number}
  `);
}

/** 전화를 거절한 업체다. 번호를 모두 비우고, 서버가 나중에 가져올 칸도 미리 막는다. */
export async function clearRefusedFirmPhones(database: Executor, input: FirmPhoneWrite): Promise<void> {
  await emptyEntries(database, input, "refused", sql`true`);
  for (const source of SOURCE_ORDER.filter(isFetchedSource)) {
    await database.execute(sql`
      insert into app.operator_firm_phone_source (supplier_party_id, source, cleared_reason, updated_at)
      values (${input.supplierPartyId}::bigint, ${source}, 'refused', ${input.at})
      on conflict (supplier_party_id, source) do nothing
    `);
  }
  await database.execute(sql`delete from app.operator_firm_phone where supplier_party_id = ${input.supplierPartyId}::bigint`);
}

async function emptyEntries(database: Executor, input: FirmPhoneWrite, reason: "wrong-number" | "refused" | "removed", which: SQL): Promise<void> {
  await database.execute(sql`
    update app.operator_firm_phone_source
       set phone_number = null, cleared_reason = ${reason}, confirmed_on = null, chosen_at = null, updated_at = ${input.at}
     where supplier_party_id = ${input.supplierPartyId}::bigint and phone_number is not null and ${which}
  `);
}
