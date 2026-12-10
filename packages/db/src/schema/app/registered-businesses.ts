/**
 * @module 책임: 워크스페이스가 자기 분석 기준으로 등록한 사업자와 그 사업장 위치를 사용자 작성 상태로
 * 소유한다.
 *
 * 여기 있는 것은 관측이 아니라 사용자가 적은 값이다. `core.supplier_party`와의 연결은 이 표에 저장하지
 * 않고 읽을 때 `eat:business-number` code value로 정확 대조해 파생한다. FK를 저장해 두면 나중에 원본에서
 * 그 사업자가 처음 관측돼도 저장된 `null`이 그대로 남아 영원히 미연결이 된다(ADR 0032 §7).
 */
import { sql } from "drizzle-orm";
import { bigint, char, check, foreignKey, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

export const registeredBusiness = appSchema.table(
  "registered_business",
  {
    registeredBusinessId: bigint("registered_business_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity()
      .primaryKey(),
    workspaceId: bigint("workspace_id", { mode: "bigint" })
      .notNull()
      .references(() => workspace.workspaceId),
    // 정규화된 사업자등록번호 10자리다. 대조 키이지 식별자가 아니므로 FK도 URL 값도 되지 않는다.
    businessNumber: char("business_number", { length: 10 }).notNull(),
    registeredByPrincipalId: bigint("registered_by_principal_id", { mode: "bigint" })
      .notNull()
      .references(() => principal.principalId),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    // 활성 등록의 유일성은 워크스페이스 안에서만 강제한다. 사업자등록번호는 공개 정보라 전역 선점은
    // 방어가 아니라 먼저 넣은 사람이 실사용자의 등록을 막는 서비스 거부다(ADR 0032 §7).
    uniqueIndex("registered_business_active_number_key")
      .on(table.workspaceId, table.businessNumber)
      .where(sql`${table.revokedAt} is null`),
    check("registered_business_number_digits", sql`${table.businessNumber} ~ '^[0-9]{10}$'`),
  ],
);

export const registeredBusinessLocation = appSchema.table(
  "registered_business_location",
  {
    // 위치 미설정은 행이 없는 것이다. 빈 문자열이나 기본 지역을 넣지 않는다.
    registeredBusinessId: bigint("registered_business_id", { mode: "bigint" })
      .primaryKey()
      .references(() => registeredBusiness.registeredBusinessId, { onDelete: "cascade" }),
    // 사용자가 적은 주소 문장 그대로다. 해석된 행정구역 코드도 좌표도 아니며 그 열을 두지 않는다.
    addressText: text("address_text").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    updatedByPrincipalId: bigint("updated_by_principal_id", { mode: "bigint" })
      .notNull()
      .references(() => principal.principalId),
  },
  (table) => [
    check(
      "registered_business_location_address_present",
      sql`length(btrim(${table.addressText})) > 0`,
    ),
  ],
);

/**
 * 지난 투찰이 없는 사업장에 운영자가 정한 eaT 참가제한지역이다(#222 사용자 결정, #419). 넣을 공고 목록은 사업장이 지난 투찰에서
 * 받은 참가제한지역 코드로 고르고, 그 기록이 없을 때만 이 줄을 읽는다. 지난 투찰이 생기면 그 관측이 앞선다 — 운영자가 적은 값이
 * 관측을 덮지 않는다(AGENTS 3).
 *
 * 등록 단위로 둔다. 같은 번호가 다른 워크스페이스에 다시 등록되면 그 계정의 지역은 운영자가 다시 정한다. 코드가 참가제한지역
 * 체계의 값인지는 FK로 묶을 수 없고, core 표를 가리키는 FK는 백필 투영의 잠금과 부딪혀 배포를 막으므로 숫자 열만 둔다 — 읽는
 * 쪽이 체계를 함께 걸어 다른 체계 코드를 버린다(AGENTS 6). 쓰는 운영자 화면은 아직 없다(#419 댓글).
 */
export const registeredBusinessEligibilityArea = appSchema.table(
  "registered_business_eligibility_area",
  {
    registeredBusinessId: bigint("registered_business_id", { mode: "bigint" }).notNull(),
    // eaT 참가제한지역 code value다. 정확히 같은 코드의 공고만 고른다(경남/김해시 ≠ 경남/전체).
    eligibilityAreaCodeValueId: bigint("eligibility_area_code_value_id", { mode: "bigint" }).notNull(),
    setByPrincipalId: bigint("set_by_principal_id", { mode: "bigint" }).notNull(),
    setAt: timestamp("set_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.registeredBusinessId, table.eligibilityAreaCodeValueId] }),
    // 표 이름이 길어 자동 이름이 해시로 나온다. 뒤 마이그레이션이 이름을 맞힐 수 있게 고정한다.
    foreignKey({
      name: "registered_business_eligibility_area_business_fkey",
      columns: [table.registeredBusinessId],
      foreignColumns: [registeredBusiness.registeredBusinessId],
    }).onDelete("cascade"),
    foreignKey({
      name: "registered_business_eligibility_area_set_by_fkey",
      columns: [table.setByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
  ],
);
