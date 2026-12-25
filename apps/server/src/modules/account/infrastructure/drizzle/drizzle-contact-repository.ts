/**
 * @module 책임: 운영자 연락처 한 줄과 워크스페이스 전화번호의 조회·교체, 운영자가 읽는 고객 연락받을 번호·이름 SQL을 소유한다(ADR 0089 결정 7,
 * #401·#682).
 *
 * 운영자 연락처는 `singleton` 키 하나라 upsert가 곧 교체다. 바꾼 시각은 DB 거래 시각 `now()`다 — 관심 지역 확인 도장과 같은 규칙이다.
 */
import { sql } from "drizzle-orm";

import type {
  ContactRepository,
  CustomerContactRecord,
  OperatorContactSettingRecord,
  ReplaceOperatorContactInput,
  ReplaceWorkspaceContactPhoneInput,
} from "../../application/contact-repository";
import { UTC_INSTANT_FORMAT, identifier, instantOf, rows, type AccountDatabase } from "./account-sql";

type OperatorContactRow = Readonly<{
  phone_number: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
  updated_at: string;
  updated_by_principal_id: string | bigint;
}>;

type PhoneRow = Readonly<{ phone_number: string }>;

const EMPTY_SETTING: OperatorContactSettingRecord = {
  contact: { phoneNumber: null, bankAccount: null },
  updatedAt: null,
  updatedByPrincipalId: null,
};

function toSetting(row: OperatorContactRow | undefined): OperatorContactSettingRecord {
  if (row === undefined) return EMPTY_SETTING;
  // 세 칸이 함께 있거나 함께 비었음은 DB check가 지킨다. 여기서는 은행 칸 하나로 계좌 유무를 읽는다.
  const bankAccount = row.bank_name === null || row.bank_account_number === null || row.bank_account_holder === null
    ? null
    : { bankName: row.bank_name, accountNumber: row.bank_account_number, accountHolder: row.bank_account_holder };
  return {
    contact: { phoneNumber: row.phone_number, bankAccount },
    updatedAt: instantOf(row.updated_at),
    updatedByPrincipalId: identifier(row.updated_by_principal_id),
  };
}

const operatorContactColumns = sql`
  phone_number, bank_name, bank_account_number, bank_account_holder,
  to_char(updated_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as updated_at,
  updated_by_principal_id`;

/**
 * 워크스페이스 연락처를 쓰는 문장은 이것 하나다. 가입은 이름과 함께, `내 계정`은 번호만 넘긴다. 이름을 넘기지 않으면(null) 전에 적은 이름을
 * 그대로 둔다 — 번호만 바꾼 사람의 이름이 지워지지 않게 한다.
 */
export async function writeWorkspaceContact(
  database: AccountDatabase,
  input: {
    readonly workspaceId: bigint;
    readonly actorPrincipalId: bigint;
    readonly phoneNumber: string;
    readonly contactName: string | null;
  },
): Promise<string | null> {
  const result = await database.execute(sql`
    insert into app.workspace_contact_phone as contact (workspace_id, phone_number, contact_name, updated_at, updated_by_principal_id)
    values (${input.workspaceId}, ${input.phoneNumber}, ${input.contactName}, now(), ${input.actorPrincipalId})
    on conflict (workspace_id) do update
      set phone_number = excluded.phone_number,
          contact_name = coalesce(excluded.contact_name, contact.contact_name),
          updated_at = excluded.updated_at,
          updated_by_principal_id = excluded.updated_by_principal_id
    returning phone_number
  `);
  return rows<PhoneRow>(result)[0]?.phone_number ?? null;
}

export class DrizzleContactRepository implements ContactRepository {
  constructor(private readonly database: AccountDatabase) {}

  async readOperatorContact(): Promise<OperatorContactSettingRecord> {
    const result = await this.database.execute(sql`
      select ${operatorContactColumns} from app.operator_contact_setting where singleton
    `);
    return toSetting(rows<OperatorContactRow>(result)[0]);
  }

  async replaceOperatorContact(input: ReplaceOperatorContactInput): Promise<OperatorContactSettingRecord> {
    const { phoneNumber, bankAccount } = input.contact;
    const result = await this.database.execute(sql`
      insert into app.operator_contact_setting
        (singleton, phone_number, bank_name, bank_account_number, bank_account_holder, updated_at, updated_by_principal_id)
      values (true, ${phoneNumber}, ${bankAccount?.bankName ?? null}, ${bankAccount?.accountNumber ?? null},
              ${bankAccount?.accountHolder ?? null}, now(), ${input.actorPrincipalId})
      on conflict (singleton) do update
        set phone_number = excluded.phone_number,
            bank_name = excluded.bank_name,
            bank_account_number = excluded.bank_account_number,
            bank_account_holder = excluded.bank_account_holder,
            updated_at = excluded.updated_at,
            updated_by_principal_id = excluded.updated_by_principal_id
      returning ${operatorContactColumns}
    `);
    return toSetting(rows<OperatorContactRow>(result)[0]);
  }

  /** 워크스페이스 경계는 `where` 하나가 지킨다. 남의 번호는 이 술어 때문에 행으로 나오지 않는다. */
  async readWorkspaceContactPhone(workspaceId: bigint): Promise<string | null> {
    const result = await this.database.execute(sql`
      select phone_number from app.workspace_contact_phone where workspace_id = ${workspaceId}
    `);
    return rows<PhoneRow>(result)[0]?.phone_number ?? null;
  }

  async readCustomerContact(workspaceId: bigint): Promise<CustomerContactRecord | null> {
    const result = await this.database.execute(sql`
      select phone.phone_number, phone.contact_name
        from app.workspace workspace
        left join app.workspace_contact_phone phone on phone.workspace_id = workspace.workspace_id
       where workspace.workspace_id = ${workspaceId}
    `);
    const row = rows<Readonly<{ phone_number: string | null; contact_name: string | null }>>(result)[0];
    return row === undefined ? null : { phoneNumber: row.phone_number, contactName: row.contact_name };
  }

  async replaceWorkspaceContactPhone(input: ReplaceWorkspaceContactPhoneInput): Promise<string | null> {
    if (input.phoneNumber === null) {
      await this.database.execute(sql`delete from app.workspace_contact_phone where workspace_id = ${input.workspaceId}`);
      return null;
    }
    return writeWorkspaceContact(this.database, { ...input, phoneNumber: input.phoneNumber, contactName: null });
  }
}
