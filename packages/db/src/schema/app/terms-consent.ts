/**
 * @module 책임: 회원이 이용약관의 어느 시행일에 언제 동의했는지를 사용자 작성 상태로 소유한다(ADR 0144, #1090).
 *
 * 개인정보 처리방침은 동의가 아니라 확인이라 여기 남기지 않는다. 약관이 바뀌어 같은 사람이 새 시행일에 다시 동의하면 행을 더하고 옛 행은 지우지
 * 않는다 — 어느 날 어떤 약관을 받아들였는지가 남아야 한다.
 */
import { bigint, date, foreignKey, primaryKey, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

export const termsConsent = appSchema.table(
  "terms_consent",
  {
    principalId: bigint("principal_id", { mode: "bigint" }).notNull(),
    // 약관은 시행일로 가린다. 번호를 따로 지으면 화면의 시행일과 이름이 둘이 된다.
    termsEffectiveDate: date("terms_effective_date", { mode: "string" }).notNull(),
    consentedAt: timestamp("consented_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // 같은 사람이 같은 약관에 두 번 동의한 행은 뜻이 없다.
    primaryKey({ name: "terms_consent_pkey", columns: [table.principalId, table.termsEffectiveDate] }),
    foreignKey({
      name: "terms_consent_principal_fkey",
      columns: [table.principalId],
      foreignColumns: [principal.principalId],
    }),
  ],
);
