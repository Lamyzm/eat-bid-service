/**
 * @module 책임: 광고성 정보(새 기능과 이용권 안내) 수신 동의를 켜고 끈 기록을 사용자 작성 상태로 소유한다(PDR-0025 결정 4, #1090).
 *
 * 지금 상태 한 칸이 아니라 켠 줄·끈 줄을 쌓는다(append-only). 정보통신망법 제50조는 수신 동의와 철회를 언제 받았는지 밝히라고
 * 하므로, 마지막 상태만 덮어쓰면 그 시각들이 사라진다. 줄이 없으면 받지 않는 것이다(기본 꺼짐).
 */
import { bigint, boolean, foreignKey, index, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

export const marketingConsentEvent = appSchema.table(
  "marketing_consent_event",
  {
    marketingConsentEventId: bigint("marketing_consent_event_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity()
      .primaryKey(),
    // 동의는 사람의 것이라 워크스페이스가 아니라 principal에 건다. 한 계정을 여럿이 써도 받는 사람은 각자 정한다.
    principalId: bigint("principal_id", { mode: "bigint" }).notNull(),
    granted: boolean("granted").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "marketing_consent_event_principal_fkey",
      columns: [table.principalId],
      foreignColumns: [principal.principalId],
    }),
    index("marketing_consent_event_principal_idx").on(table.principalId, table.marketingConsentEventId),
  ],
);
