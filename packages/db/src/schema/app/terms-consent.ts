/**
 * @module 책임: 회원이 이용약관의 어느 판(시행일)에 언제 동의했는지를 사용자 작성 상태로 소유한다(PDR-0025 결정 7, #1090).
 *
 * 개인정보 처리방침은 동의가 아니라 확인이라 여기 남기지 않는다. 약관이 바뀌면 같은 사람이 새 시행일에 다시 동의한 줄이 더해지고
 * 옛 줄은 지우지 않는다 — 어느 날 어떤 판을 받아들였는지가 분쟁 때 쓰이는 사실이다.
 */
import { bigint, date, foreignKey, timestamp, unique } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

export const termsConsent = appSchema.table(
  "terms_consent",
  {
    termsConsentId: bigint("terms_consent_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    principalId: bigint("principal_id", { mode: "bigint" }).notNull(),
    // 약관의 판은 시행일 하나로 가린다. 판 번호를 따로 지으면 화면의 시행일과 두 이름이 생긴다.
    termsEffectiveDate: date("terms_effective_date", { mode: "string" }).notNull(),
    consentedAt: timestamp("consented_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "terms_consent_principal_fkey",
      columns: [table.principalId],
      foreignColumns: [principal.principalId],
    }),
    // 같은 판에 두 번 동의한 줄은 뜻이 없다. 다시 부른 가입 요청이 줄을 늘리지 않게 한다.
    unique("terms_consent_principal_effective_date_key").on(table.principalId, table.termsEffectiveDate),
  ],
);
