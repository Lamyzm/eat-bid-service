/**
 * @module 책임: 운영자가 고객 목록을 거르고, 고객 한 명을 열고, 고객 이름을 바꾸는 use case와 고객 이름·이용권 요약·사업장 상태 규칙을
 * 소유한다(admin-area §3.1·§6.4·§7, #384).
 *
 * 셋을 한 모듈에 두는 이유는 같은 이유로 바뀌기 때문이다 — 목록 줄과 고객 화면이 같은 이름 규칙과 같은 이용권 요약을 보인다. 인가(운영자인가)는
 * controller의 guard가 진다.
 */
import { operatorCustomerEndingWindowDays } from "@eatbid/contracts";
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { AccountPassHistory, AccountPassGrantReasonRecord, AccountPassEventKindRecord } from "../../entitlement/application/account-pass-store";
import { cancelCheck, counted } from "../../entitlement/application/administer-account-passes";
import { kstDateOf, startOfKstDay } from "../../entitlement/domain/account-pass-period";
import { AccountDependencyUnavailable } from "./account-repository";
import type {
  OperatorCustomerBusinessRow,
  OperatorCustomerChangedFilterRecord,
  OperatorCustomerDetailRow,
  OperatorCustomerFilter,
  OperatorCustomerListBusinessRow,
  OperatorCustomerNoteMatchRow,
  OperatorCustomerNameRecord,
  OperatorCustomerQueryRecord,
  OperatorCustomerReader,
  OperatorCustomerRow,
  OperatorCustomerSortRecord,
  OperatorCustomerStateCountsRecord,
  OperatorCustomerStateFilterRecord,
} from "./operator-customer-reader";

export const operatorCustomerPageSize = 50;
// 고객 준비 상태(`getMyReadiness`)의 `만료 7일 전`과 같은 창이어야 해서 계약의 한 상수를 쓴다.
export const operatorCustomerEndingDays = operatorCustomerEndingWindowDays;
const maxMonths = 12;

export class OperatorCustomerNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Operator customer was not found");
    this.name = "OperatorCustomerNotFound";
  }
}

export type OperatorPassStateRecord = "none" | "active" | "ending" | "expired";

export interface OperatorPassSummary {
  readonly state: OperatorPassStateRecord;
  readonly endsAt: Temporal.Instant | null;
  readonly lastPass: {
    readonly accountPassId: bigint;
    readonly months: number | null;
    readonly reason: AccountPassGrantReasonRecord;
    readonly payerName: string | null;
  } | null;
  readonly latestEvent: {
    readonly kind: AccountPassEventKindRecord;
    readonly accountPassId: bigint;
    readonly occurredAt: Temporal.Instant;
    readonly previousEndsAt: Temporal.Instant | null;
    readonly nextEndsAt: Temporal.Instant | null;
    readonly cancelableUntil: Temporal.Instant | null;
  } | null;
  readonly payerName: string | null;
}

export interface OperatorSameNumberCustomerView {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
}

/** 조회 줄에서 화면으로 가며 바뀌는 칸이다: 상태를 붙이고, 같은 번호 고객은 이름 재료 대신 이름을 싣는다. */
type BusinessView<Row extends OperatorCustomerListBusinessRow> = Omit<Row, "sameNumberCustomers"> & {
  readonly status: OperatorBusinessStatusRecord;
  readonly sameNumberCustomers: readonly OperatorSameNumberCustomerView[];
};

export type OperatorCustomerListBusinessView = BusinessView<OperatorCustomerListBusinessRow>;

export interface OperatorCustomerSummaryView {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
  readonly createdAt: Temporal.Instant;
  readonly loginEmails: readonly string[];
  readonly businessCount: number;
  readonly businessSlots: number | null;
  readonly businesses: readonly OperatorCustomerListBusinessView[];
  readonly sameNumberBusinessCount: number;
  readonly noValueBusinessCount: number;
  readonly isNew: boolean;
  readonly pass: OperatorPassSummary;
  readonly monthBidCount: number;
}

export interface OperatorCustomerPageView {
  readonly items: readonly OperatorCustomerSummaryView[];
  readonly total: number;
  readonly page: number;
  readonly counts: OperatorCustomerStateCountsRecord;
  readonly asOf: Temporal.Instant;
}

export type OperatorBusinessStatusRecord =
  | "same-number"
  | "conflict"
  | "unobserved"
  | "no-pass"
  | "expired"
  | "learned"
  | "formula";

export type OperatorCustomerBusinessView = BusinessView<OperatorCustomerBusinessRow>;

export interface OperatorCustomerView {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
  readonly operatorName: string | null;
  readonly createdAt: Temporal.Instant;
  readonly members: readonly { readonly email: string; readonly joinedAt: Temporal.Instant }[];
  readonly businesses: readonly OperatorCustomerBusinessView[];
  readonly pass: OperatorPassSummary;
  readonly asOf: Temporal.Instant;
}

const KST = "Asia/Seoul";

function isBefore(left: Temporal.Instant, right: Temporal.Instant): boolean {
  return Temporal.Instant.compare(left, right) < 0;
}

/** 운영자 이름 → 대표 사업장 상호와 나머지 수 → 이름 없음 차례다(admin-area §3.1). */
export function customerName(input: {
  readonly operatorName: string | null;
  readonly representativeLabel: string | null;
  readonly businessCount: number;
}): OperatorCustomerNameRecord {
  if (input.operatorName !== null) return { kind: "operator", text: input.operatorName };
  if (input.representativeLabel !== null) {
    return { kind: "business", label: input.representativeLabel, otherBusinessCount: Math.max(0, input.businessCount - 1) };
  }
  return { kind: "unnamed" };
}

/** 기간이 시작 날짜에 정확히 N달을 더한 날 0시에 끝나면 N이다. 만료일로 준 줄(`직접`)이나 해지로 잘린 줄은 null이다. */
function monthsOf(startsAt: Temporal.Instant, endsAt: Temporal.Instant): number | null {
  const start = kstDateOf(startsAt);
  for (let months = 1; months <= maxMonths; months += 1) {
    if (Temporal.Instant.compare(startOfKstDay(start.add({ months })), endsAt) === 0) return months;
  }
  return null;
}

/**
 * 이용권 줄과 기록에서 지금 상태·한 번 누름 연장 재료·가장 최근 기록을 만든다. 살아 있음과 취소 기한은 이용권 규칙(`counted`·`cancelCheck`)을
 * 그대로 쓴다 — 목록과 이용권 판이 다른 규칙으로 "이용 중"을 말하면 운영자가 어느 쪽을 믿을지 모른다.
 */
export function passSummary(history: AccountPassHistory, now: Temporal.Instant): OperatorPassSummary {
  let endsAt: Temporal.Instant | null = null;
  let latest: AccountPassHistory["passes"][number] | null = null;
  let payerName: string | null = null;
  let payerPassId = 0n;
  for (const pass of history.passes) {
    if (counted(pass) && (endsAt === null || isBefore(endsAt, pass.endsAt))) endsAt = pass.endsAt;
    if (pass.canceledAt !== null) continue;
    if (latest === null || latest.accountPassId < pass.accountPassId) latest = pass;
    if (pass.payerName !== null && payerPassId < pass.accountPassId) {
      payerName = pass.payerName;
      payerPassId = pass.accountPassId;
    }
  }
  const endingBefore = now.toZonedDateTimeISO(KST).add({ days: operatorCustomerEndingDays }).toInstant();
  const state: OperatorPassStateRecord = endsAt === null
    ? "none"
    : !isBefore(now, endsAt) ? "expired" : !isBefore(endingBefore, endsAt) ? "ending" : "active";

  const check = cancelCheck(history, now);
  let newest: AccountPassHistory["events"][number] | null = null;
  for (const event of history.events) {
    if (newest === null || isBefore(newest.occurredAt, event.occurredAt)) newest = event;
  }
  return {
    state,
    endsAt,
    lastPass: latest === null ? null : {
      accountPassId: latest.accountPassId,
      months: monthsOf(latest.startsAt, latest.endsAt),
      reason: latest.reason,
      payerName: latest.payerName,
    },
    latestEvent: newest === null ? null : {
      kind: newest.kind,
      accountPassId: newest.accountPassId,
      occurredAt: newest.occurredAt,
      previousEndsAt: newest.previousEndsAt,
      nextEndsAt: newest.nextEndsAt,
      cancelableUntil: check.kind === "cancelable" && check.pass.accountPassId === newest.accountPassId
        && (newest.kind === "granted" || newest.kind === "extended")
        ? check.deadline
        : null,
    },
    payerName,
  };
}

/**
 * 한 줄에 상태 하나다. 사업장 사실(대조)이 이용권보다 먼저다 — 이용권을 줘도 값이 안 나가는 까닭을 가리지 않는다. 같은 번호는 상태가 아니다
 * — 같은 번호여도 값을 막지 않으므로(#473) 값 상태를 그대로 보이고, 같은 번호인 다른 고객은 `sameNumberCustomers`가 따로 싣는다.
 * `same-number`는 계약에 남아 있지만(배포 중 옛 web 호환) 이 판정은 내지 않는다.
 */
export function businessStatus(business: OperatorCustomerListBusinessRow, pass: OperatorPassStateRecord): OperatorBusinessStatusRecord {
  if (business.supplier.kind === "conflict") return "conflict";
  if (business.supplier.kind === "unobserved") return "unobserved";
  if (pass === "none") return "no-pass";
  if (pass === "expired") return "expired";
  return business.learned ? "learned" : "formula";
}

function businessView<Row extends OperatorCustomerListBusinessRow>(business: Row, pass: OperatorPassStateRecord): BusinessView<Row> {
  return {
    ...business,
    status: businessStatus(business, pass),
    sameNumberCustomers: business.sameNumberCustomers.map((other) => ({ workspaceId: other.workspaceId, name: customerName(other) })),
  };
}

/** 검색어를 다듬는다. 하이픈을 뺀 숫자가 셋 이상이면 사업자번호 앞자리로도 찾는다. 걷은 뒤 비면 검색하지 않는다. */
export function customerQuery(raw: string | undefined): OperatorCustomerQueryRecord | null {
  const text = raw?.trim() ?? "";
  if (text === "") return null;
  const digits = text.replaceAll("-", "");
  return { text, businessNumberPrefix: /^[0-9]{3,10}$/.test(digits) ? digits : null };
}

function monthWindow(now: Temporal.Instant): { readonly start: Temporal.Instant; readonly end: Temporal.Instant } {
  const today = kstDateOf(now);
  const first = today.with({ day: 1 });
  return { start: startOfKstDay(first), end: startOfKstDay(first.add({ months: 1 })) };
}

function changedSince(now: Temporal.Instant, changed: OperatorCustomerChangedFilterRecord): Temporal.Instant {
  const today = kstDateOf(now);
  return changed === "week" ? startOfKstDay(today.subtract({ days: 6 })) : startOfKstDay(today);
}

function customerFilter(
  now: Temporal.Instant,
  input: {
    readonly q?: string | undefined;
    readonly state: OperatorCustomerStateFilterRecord;
    readonly changed: OperatorCustomerChangedFilterRecord;
    readonly sort: OperatorCustomerSortRecord;
  },
  window: { readonly offset: number; readonly limit: number },
): OperatorCustomerFilter {
  const month = monthWindow(now);
  return {
    query: customerQuery(input.q),
    state: input.state,
    changed: input.changed,
    sort: input.sort,
    offset: window.offset,
    limit: window.limit,
    now,
    endingBefore: now.toZonedDateTimeISO(KST).add({ days: operatorCustomerEndingDays }).toInstant(),
    monthStart: month.start,
    monthEnd: month.end,
    changedSince: changedSince(now, input.changed),
  };
}

export class BrowseOperatorCustomers {
  constructor(private readonly reader: OperatorCustomerReader, private readonly clock: Clock) {}

  list(input: {
    readonly q?: string | undefined;
    readonly state: OperatorCustomerStateFilterRecord;
    readonly changed: OperatorCustomerChangedFilterRecord;
    readonly sort: OperatorCustomerSortRecord;
    readonly page: number;
  }): Effect.Effect<OperatorCustomerPageView, AccountDependencyUnavailable> {
    const now = this.clock.now();
    return Effect.tryPromise({
      try: async (): Promise<OperatorCustomerPageView> => {
        const page = await this.reader.findPage(customerFilter(now, input, {
          offset: (input.page - 1) * operatorCustomerPageSize,
          limit: operatorCustomerPageSize,
        }));
        return {
          items: page.rows.map((row) => summary(row, page.histories.get(row.workspaceId), now)),
          total: page.total,
          page: input.page,
          counts: page.counts,
          asOf: now,
        };
      },
      catch: (cause) => new AccountDependencyUnavailable(cause),
    });
  }

  /**
   * 목록 줄에 붙일 기록 조각이다. 목록과 같은 검색어 다듬기·같은 지금 시각 규칙으로 고객 집합을 만들고, 칩·최근 변경·정렬은 보지 않는다 —
   * 화면이 지금 보이는 줄에 고객 번호로 붙이므로 어느 칩에서든 같은 조각이다. 걷은 검색어가 비면 빈 목록이다.
   */
  noteMatches(q: string, limit: number): Effect.Effect<readonly OperatorCustomerNoteMatchRow[], AccountDependencyUnavailable> {
    const now = this.clock.now();
    return Effect.tryPromise({
      try: () => this.reader.findNoteMatches(customerFilter(now, { q, state: "all", changed: "all", sort: "number" }, { offset: 0, limit })),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    });
  }

  get(workspaceId: bigint): Effect.Effect<OperatorCustomerView, AccountDependencyUnavailable | OperatorCustomerNotFound> {
    const now = this.clock.now();
    return Effect.tryPromise({
      try: () => this.reader.findOne(workspaceId, monthWindow(now)),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((row) => row === null ? Effect.fail(new OperatorCustomerNotFound()) : Effect.succeed(detail(row, now))));
  }

  /** 앞뒤 공백을 걷고 비면 지운다. 바꾼 뒤의 고객을 다시 읽어 돌려준다. */
  rename(workspaceId: bigint, name: string | null): Effect.Effect<OperatorCustomerView, AccountDependencyUnavailable | OperatorCustomerNotFound> {
    const trimmed = name?.trim() ?? "";
    return Effect.tryPromise({
      try: () => this.reader.rename(workspaceId, trimmed === "" ? null : trimmed),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((found) => found ? this.get(workspaceId) : Effect.fail(new OperatorCustomerNotFound())));
  }
}

const emptyHistory = (workspaceId: bigint): AccountPassHistory => ({ workspaceId, passes: [], events: [] });

function summary(row: OperatorCustomerRow, history: AccountPassHistory | undefined, now: Temporal.Instant): OperatorCustomerSummaryView {
  const pass = passSummary(history ?? emptyHistory(row.workspaceId), now);
  const live = pass.state === "active" || pass.state === "ending";
  return {
    workspaceId: row.workspaceId,
    name: customerName(row),
    createdAt: row.createdAt,
    loginEmails: row.loginEmails,
    businessCount: row.businessCount,
    businessSlots: row.businessSlots,
    businesses: row.businesses.map((business) => businessView(business, pass.state)),
    sameNumberBusinessCount: row.sameNumberBusinessCount,
    noValueBusinessCount: live ? row.blockedBusinessCount : 0,
    isNew: row.isNew,
    pass,
    monthBidCount: row.monthBidCount,
  };
}

function detail(row: OperatorCustomerDetailRow, now: Temporal.Instant): OperatorCustomerView {
  const pass = passSummary(row.history, now);
  const representative = row.businesses[0];
  const representativeLabel = representative?.supplier.kind === "linked" ? representative.supplier.label : null;
  return {
    workspaceId: row.workspaceId,
    name: customerName({ operatorName: row.operatorName, representativeLabel, businessCount: row.businesses.length }),
    operatorName: row.operatorName,
    createdAt: row.createdAt,
    members: row.members,
    businesses: row.businesses.map((business) => businessView(business, pass.state)),
    pass,
    asOf: now,
  };
}

