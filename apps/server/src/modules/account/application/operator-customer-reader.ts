/**
 * @module 책임: 운영자 고객 목록·고객 한 명·고객 이름 바꾸기가 저장소에 묻는 port와 그 사실 모양을 소유한다(admin-area §6·§7, #384).
 *
 * 거르기·정렬·쪽 나누기·칩 수는 저장소가 한 번에 센다(admin-area §12). 이용권의 지금 상태와 취소 기한은 이 port가 아니라 이용권 규칙
 * (entitlement)이 이용권 줄로 정한다 — 같은 판단을 SQL과 TypeScript에 두 벌 두지 않는다. 저장소가 SQL로 정하는 것은 거르기에 필요한
 * "가장 늦은 끝" 하나뿐이고, 그것도 이용권 규칙과 같은 반열림 정의다.
 */
import type { Temporal } from "@eatbid/domain";

import type { AccountPassHistory } from "../../entitlement/application/account-pass-store";
import type { CodeReferenceRecord } from "../../procurement/application/auction-reader";
import type { OperatorNoteChannelRecord } from "./operator-notes";

export type OperatorCustomerStateFilterRecord = "all" | "new" | "active" | "ending" | "expired" | "no-value" | "over" | "unobserved" | "no-area";
export type OperatorCustomerChangedFilterRecord = "all" | "today" | "week";
export type OperatorCustomerSortRecord = "ends" | "joined" | "name" | "number";

export interface OperatorCustomerFilter {
  readonly query: OperatorCustomerQueryRecord | null;
  readonly state: OperatorCustomerStateFilterRecord;
  readonly changed: OperatorCustomerChangedFilterRecord;
  readonly sort: OperatorCustomerSortRecord;
  readonly offset: number;
  readonly limit: number;
  readonly now: Temporal.Instant;
  // 만료 7일 전 칩의 끝이다(지금 + 7일).
  readonly endingBefore: Temporal.Instant;
  // 이번 달(KST) 첫날 0시와 다음 달 첫날 0시다.
  readonly monthStart: Temporal.Instant;
  readonly monthEnd: Temporal.Instant;
  // `today`·`week` 거르기의 시작이다. `all`이면 쓰지 않는다.
  readonly changedSince: Temporal.Instant;
}

/** 검색어를 저장소가 쓰기 좋게 미리 나눈다. 숫자만 셋 이상이면 사업자번호 앞자리로도 찾는다. */
export interface OperatorCustomerQueryRecord {
  readonly text: string;
  readonly businessNumberPrefix: string | null;
}

export type OperatorCustomerNameRecord =
  | { readonly kind: "operator"; readonly text: string }
  | { readonly kind: "business"; readonly label: string; readonly otherBusinessCount: number }
  | { readonly kind: "unnamed" };

export interface OperatorCustomerRow {
  readonly workspaceId: bigint;
  readonly operatorName: string | null;
  // 대표 사업장(먼저 등록하고 빼지 않은 사업장)의 eaT 상호다. 업체가 하나로 대조되고 명단에 이름이 있을 때만 있다.
  readonly representativeLabel: string | null;
  readonly createdAt: Temporal.Instant;
  readonly loginEmails: readonly string[];
  readonly businessCount: number;
  // 운영자가 정한 사업장 칸 수다. 정한 적이 없으면 null이다(ADR 0146).
  readonly businessSlots: number | null;
  // 등록 차례(대표 사업장이 맨 앞)다.
  readonly businesses: readonly OperatorCustomerListBusinessRow[];
  // 지금 든 자리의 지역이다. 품목이 여럿이어도 지역마다 한 번이고 지역 코드 순이다(ADR 0152).
  readonly seatAreas: readonly CodeReferenceRecord[];
  readonly sameNumberBusinessCount: number;
  // 대조가 안 됐거나 둘로 갈렸거나 같은 번호가 다른 고객에도 있는 사업장 수다. 이용권 상태와 묶어 `값 못 받는 사업장`이 된다.
  readonly blockedBusinessCount: number;
  // 새 고객 판정(`new-customer-sql.ts`)이다. `새 고객` 칩과 같은 SQL이라 줄 표지와 칩 수가 갈리지 않는다.
  readonly isNew: boolean;
  readonly monthBidCount: number;
}

export interface OperatorCustomerStateCountsRecord {
  readonly all: number;
  readonly new: number;
  readonly active: number;
  readonly ending: number;
  readonly expired: number;
  readonly noValue: number;
  readonly over: number;
  readonly unobserved: number;
  // 이용 중인데 어느 자리에도 들지 않은 고객이다.
  readonly noArea: number;
}

export interface OperatorCustomerPage {
  readonly rows: readonly OperatorCustomerRow[];
  // 쪽 줄마다의 이용권 줄과 기록이다. 상태·취소 기한은 이용권 규칙이 여기서 정한다.
  readonly histories: ReadonlyMap<bigint, AccountPassHistory>;
  readonly total: number;
  readonly counts: OperatorCustomerStateCountsRecord;
}

export type OperatorBusinessSupplierRecord =
  | { readonly kind: "linked"; readonly supplierPartyId: bigint; readonly label: string | null }
  | { readonly kind: "unobserved" }
  | { readonly kind: "conflict" };

/**
 * 같은 번호를 살아 있게 등록한 다른 고객이다. 운영자가 붙인 이름만 싣고 상호로 대신하지 않는다 — 같은 번호라 지금 보는 사업장의 상호와 같은 글이
 * 되기 쉬워 누구인지 알 수 없다.
 */
export interface OperatorSameNumberCustomerRow {
  readonly workspaceId: bigint;
  readonly operatorName: string | null;
}

export interface OperatorCustomerBusinessRow {
  readonly registeredBusinessId: bigint;
  readonly businessNumber: string;
  readonly registeredAt: Temporal.Instant;
  readonly supplier: OperatorBusinessSupplierRecord;
  readonly learned: boolean;
  // 고객 번호 차례다.
  readonly sameNumberCustomers: readonly OperatorSameNumberCustomerRow[];
  readonly monthBidCount: number;
}

/** 목록 줄의 사업장이다. 공고 수는 고객 한 명을 열었을 때만 사업장마다 센다. */
export type OperatorCustomerListBusinessRow = Omit<OperatorCustomerBusinessRow, "monthBidCount">;

export interface OperatorCustomerDetailRow {
  readonly workspaceId: bigint;
  readonly operatorName: string | null;
  readonly createdAt: Temporal.Instant;
  readonly members: readonly { readonly email: string; readonly joinedAt: Temporal.Instant }[];
  readonly businesses: readonly OperatorCustomerBusinessRow[];
  readonly history: AccountPassHistory;
}

/** 검색어가 연락 기록 글로만 걸린 고객과 걸린 가장 최근 기록이다(admin-ia spec §1.1). */
export interface OperatorCustomerNoteMatchRow {
  readonly workspaceId: bigint;
  readonly noteId: bigint;
  readonly channel: OperatorNoteChannelRecord;
  readonly body: string;
  readonly writtenAt: Temporal.Instant;
}

export interface OperatorCustomerReader {
  findPage(filter: OperatorCustomerFilter): Promise<OperatorCustomerPage>;
  /**
   * 목록과 같은 고객 집합·검색 칸에서, 다른 칸으로는 걸리지 않고 숨기지 않은 연락 기록 글로만 걸린 고객을 고른다. 상태 칩·최근 변경·
   * 정렬·쪽은 보지 않는다 — 화면이 보이는 줄에 고객 번호로 붙인다. 최근 기록 순으로 `limit`에서 자른다.
   */
  findNoteMatches(filter: OperatorCustomerFilter): Promise<readonly OperatorCustomerNoteMatchRow[]>;
  /** 고객이 없으면 null이다. */
  findOne(workspaceId: bigint, month: { readonly start: Temporal.Instant; readonly end: Temporal.Instant }): Promise<OperatorCustomerDetailRow | null>;
  /** 고객이 없으면 false다. null은 운영자 이름을 지운다. */
  rename(workspaceId: bigint, operatorName: string | null): Promise<boolean>;
}
