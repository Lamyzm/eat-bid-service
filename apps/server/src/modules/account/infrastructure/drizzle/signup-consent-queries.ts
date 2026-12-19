/**
 * @module 책임: 가입 동의 줄 쓰기, 광고성 정보 수신 동의의 append-only 기록·현재 상태 읽기, 첫 화면 시각 읽기·남기기 SQL을 소유한다(#1090).
 *
 * 시각은 DB 거래 시각 `now()`다 — 연락처·관심 지역 도장과 같은 규칙이고, 계정과 같은 transaction에 쓰는 동의 줄이 계정 생성 시각과
 * 같은 시계를 본다.
 */
import { sql } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import type { MarketingConsentRecord, SignupConsentRecord } from "../../application/account-repository";
import { UTC_INSTANT_FORMAT, instantOf, rows, type AccountDatabase } from "./account-sql";

type MarketingRow = Readonly<{ granted: boolean; recorded_at: string }>;

const NOT_GRANTED: MarketingConsentRecord = { granted: false, changedAt: null };

function toMarketing(row: MarketingRow | undefined): MarketingConsentRecord {
  return row === undefined ? NOT_GRANTED : { granted: row.granted, changedAt: instantOf(row.recorded_at) };
}

const latestMarketing = (principalId: bigint) => sql`
  select granted, to_char(recorded_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as recorded_at
    from app.marketing_consent_event
   where principal_id = ${principalId}
   order by marketing_consent_event_id desc
   limit 1`;

/**
 * 새로 만든 principal에 동의를 남긴다. 계정을 만드는 transaction 안에서만 부른다 — 계정과 동의 줄이 함께 생기거나 함께 안 생긴다.
 * 수신 동의는 켰을 때만 줄을 남긴다. 줄이 없는 것이 곧 받지 않는 중이라 끈 줄을 미리 쌓을 까닭이 없다.
 */
export async function recordSignupConsent(
  transaction: AccountDatabase,
  principalId: bigint,
  consent: SignupConsentRecord,
): Promise<void> {
  await transaction.execute(sql`
    insert into app.terms_consent (principal_id, terms_effective_date)
    values (${principalId}, ${consent.termsEffectiveDate}::date)
  `);
  if (consent.marketingConsent) {
    await transaction.execute(sql`
      insert into app.marketing_consent_event (principal_id, granted) values (${principalId}, true)
    `);
  }
}

export async function readMarketingConsent(database: AccountDatabase, principalId: bigint): Promise<MarketingConsentRecord> {
  return toMarketing(rows<MarketingRow>(await database.execute(latestMarketing(principalId)))[0]);
}

/**
 * 지금 상태와 같으면 줄을 더하지 않는다. 같은 사람의 동시 요청 둘은 principal 행 잠금으로 줄 세워, 둘 다 "지금과 다르다"고 보고 같은 값을
 * 두 번 쌓는 일을 막는다.
 */
export async function recordMarketingConsent(
  database: AccountDatabase,
  input: { readonly principalId: bigint; readonly granted: boolean },
): Promise<MarketingConsentRecord> {
  return database.transaction(async (transaction) => {
    await transaction.execute(sql`
      select principal_id from app.principal where principal_id = ${input.principalId} for update
    `);
    const current = await readMarketingConsent(transaction, input.principalId);
    if (current.granted === input.granted) return current;
    await transaction.execute(sql`
      insert into app.marketing_consent_event (principal_id, granted) values (${input.principalId}, ${input.granted})
    `);
    return readMarketingConsent(transaction, input.principalId);
  });
}

export async function readWelcomedAt(database: AccountDatabase, principalId: bigint): Promise<Temporal.Instant | null> {
  const result = await database.execute(sql`
    select to_char(welcomed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as welcomed_at
      from app.principal
     where principal_id = ${principalId}
  `);
  const value = rows<Readonly<{ welcomed_at: string | null }>>(result)[0]?.welcomed_at ?? null;
  return value === null ? null : instantOf(value);
}

export async function markWelcomed(database: AccountDatabase, principalId: bigint): Promise<void> {
  await database.execute(sql`
    update app.principal set welcomed_at = now() where principal_id = ${principalId} and welcomed_at is null
  `);
}
