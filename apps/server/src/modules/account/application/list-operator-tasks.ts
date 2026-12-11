/**
 * @module 책임: 운영 할 일 다섯 종류를 각 사실의 소유 port에서 읽어 한 응답으로 묶는 use case를 소유한다(ADR 0094 결정 1, admin-ia spec §3, #701).
 *
 * 판정은 port의 SQL이 한다. 여기서는 종류를 고르고, 지역 정할 사업장·업체 우리 고객처럼 다른 모듈의 집합이 필요한 판정에 그 집합을 넘기고,
 * 줄마다 고객·업체 설명을 붙이기만 한다. 할 일 쪽에 판정 규칙이 쌓이면 칩·고객 화면과 수가 갈린다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { PassTaskReader, PassTaskRow, PassTaskWindow } from "../../entitlement/application/pass-task-reader";
import { AccountDependencyUnavailable } from "./account-repository";
import type { OperatorSharedCustomers, SharedSummaryView } from "./operator-shared-customers";
import type {
  FollowUpTaskRow,
  NewCustomerTaskRow,
  OperatorTaskCustomerRecord,
  OperatorTaskFirmRecord,
  OperatorTaskPage,
  OperatorTaskReader,
  OperatorTaskSlice,
} from "./operator-task-reader";

const KST = "Asia/Seoul";

export const operatorTaskKinds = ["new-customer", "expiring", "expired", "unset-area", "follow-up"] as const;
export type OperatorTaskKindRecord = (typeof operatorTaskKinds)[number];

export interface UnsetAreaTaskRow {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  readonly businessNumber: string;
  readonly label: string | null;
  readonly supplier: "linked" | "unobserved" | "conflict";
  readonly registeredAt: Temporal.Instant;
}

/**
 * 지역 정할 사업장의 원천이다. 넣을 지역 판정은 procurement가 소유하므로(넣을 공고 목록과 같은 읽기) 그쪽 use case가 구현한다.
 * 대상은 `workspaceIds`(이용권이 살아 있거나 새 고객인 계정)의 살아 있는 사업장이다.
 */
export interface UnsetAreaTaskSource {
  unsetForTasks(input: {
    readonly workspaceIds: readonly bigint[];
    readonly asOf: Temporal.Instant;
    readonly page: OperatorTaskPage;
  }): Promise<OperatorTaskSlice<UnsetAreaTaskRow>>;
}

const UNKNOWN_CUSTOMER: OperatorTaskCustomerRecord = { name: { kind: "unnamed" }, lastContact: null };

export type OperatorTaskRecord =
  | {
    readonly kind: "new-customer";
    readonly workspaceId: bigint;
    readonly customer: OperatorTaskCustomerRecord;
    readonly registeredAt: Temporal.Instant;
    readonly sameNumberCustomerCount: number;
    /** 요청했을 때만 있다(`include=shared`, #707). */
    readonly shared?: SharedSummaryView;
  }
  | { readonly kind: "expiring" | "expired"; readonly workspaceId: bigint; readonly customer: OperatorTaskCustomerRecord; readonly endsAt: Temporal.Instant }
  | { readonly kind: "unset-area"; readonly workspaceId: bigint; readonly customer: OperatorTaskCustomerRecord } & Omit<UnsetAreaTaskRow, "workspaceId">
  | {
    readonly kind: "follow-up";
    readonly target:
      | { readonly kind: "customer"; readonly workspaceId: bigint; readonly customer: OperatorTaskCustomerRecord }
      | { readonly kind: "firm"; readonly supplierPartyId: bigint; readonly firm: OperatorTaskFirmRecord };
    readonly nextContactOn: Temporal.PlainDate;
  };

export interface OperatorTaskGroupView {
  readonly kind: OperatorTaskKindRecord;
  readonly count: number;
  readonly items: readonly OperatorTaskRecord[];
}

export interface OperatorTaskListView {
  readonly asOf: Temporal.Instant;
  readonly today: Temporal.PlainDate;
  readonly page: number;
  readonly groups: readonly OperatorTaskGroupView[];
}

export interface ListOperatorTasksInput {
  readonly kind: OperatorTaskKindRecord | null;
  readonly page: number;
  /** 새 고객 줄에 함께 넣은 고객 요약을 붙인다(#707). */
  readonly includeShared?: boolean;
}

type RawSlices = {
  readonly "new-customer"?: OperatorTaskSlice<NewCustomerTaskRow>;
  readonly expiring?: OperatorTaskSlice<PassTaskRow>;
  readonly expired?: OperatorTaskSlice<PassTaskRow>;
  readonly "unset-area"?: OperatorTaskSlice<UnsetAreaTaskRow>;
  readonly "follow-up"?: OperatorTaskSlice<FollowUpTaskRow>;
};

export class ListOperatorTasks {
  constructor(
    private readonly tasks: OperatorTaskReader,
    private readonly passes: PassTaskReader,
    private readonly unsetAreas: UnsetAreaTaskSource,
    private readonly shared: OperatorSharedCustomers,
    private readonly clock: Clock,
    private readonly pageSize: number,
    private readonly firmCustomerLimit: number,
  ) {}

  /** 종류를 고르면 그 종류만 `page` 쪽으로, 고르지 않으면 다섯 종류의 앞 쪽을 낸다. 0건 묶음도 싣는다 — 숨기는 것은 화면이다. */
  list(input: ListOperatorTasksInput): Effect.Effect<OperatorTaskListView, AccountDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    });
  }

  private async read(input: ListOperatorTasksInput): Promise<OperatorTaskListView> {
    const asOf = this.clock.now();
    const window: PassTaskWindow = { now: asOf, today: asOf.toZonedDateTimeISO(KST).toPlainDate() };
    const kinds = input.kind === null ? operatorTaskKinds : [input.kind];
    const page: OperatorTaskPage = {
      offset: input.kind === null ? 0 : (input.page - 1) * this.pageSize,
      limit: this.pageSize,
    };
    const wants = (kind: OperatorTaskKindRecord) => kinds.includes(kind);

    // 지역 정할 사업장과 업체의 우리 고객은 새 고객·이용권 집합을 쓴다. 필요한 종류가 있을 때만 읽는다.
    const needsSets = wants("unset-area") || wants("follow-up");
    const [newIds, standing] = needsSets
      ? await Promise.all([this.tasks.newCustomerIds(), this.passes.standing(window)])
      : [[], { active: [], recentlyEnded: [], endsAt: new Map() }];

    const [newCustomers, expiring, expired, unsetArea, followUp] = await Promise.all([
      wants("new-customer") ? this.tasks.newCustomers(page) : undefined,
      wants("expiring") ? this.passes.expiring(window, page) : undefined,
      wants("expired") ? this.passes.expired(window, page) : undefined,
      wants("unset-area")
        ? this.unsetAreas.unsetForTasks({ workspaceIds: union(standing.active, newIds), asOf, page })
        : undefined,
      wants("follow-up") ? this.tasks.followUps(window.today, page) : undefined,
    ]);
    const slices: RawSlices = {
      "new-customer": newCustomers,
      expiring,
      expired,
      "unset-area": unsetArea,
      "follow-up": followUp,
    };

    const customerIds = union(
      (newCustomers?.rows ?? []).map((row) => row.workspaceId),
      (expiring?.rows ?? []).map((row) => row.workspaceId),
      (expired?.rows ?? []).map((row) => row.workspaceId),
      (unsetArea?.rows ?? []).map((row) => row.workspaceId),
      (followUp?.rows ?? []).flatMap((row) => row.target.kind === "customer" ? [row.target.workspaceId] : []),
    );
    const firmIds = union((followUp?.rows ?? []).flatMap((row) => row.target.kind === "firm" ? [row.target.supplierPartyId] : []));
    const [customers, firms] = await Promise.all([
      customerIds.length === 0 ? new Map<bigint, OperatorTaskCustomerRecord>() : this.tasks.describeCustomers(customerIds),
      firmIds.length === 0
        ? new Map<bigint, OperatorTaskFirmRecord>()
        // 세는 고객: 이용권이 살아 있음 · 끝난 지 14일 안(환불 해지 제외) · 새 고객(spec §3).
        : this.tasks.describeFirms(firmIds, union(standing.active, standing.recentlyEnded, newIds), this.firmCustomerLimit),
    ]);
    const customer = (workspaceId: bigint) => customers.get(workspaceId) ?? UNKNOWN_CUSTOMER;
    // 함께 넣은 고객은 공고 집합을 세는 무거운 읽기라 새 고객 줄이 있고 화면이 요청했을 때만 센다.
    const newRows = newCustomers?.rows ?? [];
    const shared = input.includeShared === true && newRows.length > 0
      ? await this.shared.summaries(newRows.map((row) => row.workspaceId), asOf, await this.shared.counted(asOf))
      : undefined;

    return {
      asOf,
      today: window.today,
      page: input.kind === null ? 1 : input.page,
      groups: kinds.map((kind): OperatorTaskGroupView => {
        switch (kind) {
          case "new-customer":
            return group(kind, slices[kind], (row) => {
              const summary = shared?.get(row.workspaceId);
              return { kind, customer: customer(row.workspaceId), ...row, ...(summary === undefined ? {} : { shared: summary }) };
            });
          case "expiring":
          case "expired":
            return group(kind, slices[kind], (row) => ({ kind, customer: customer(row.workspaceId), ...row }));
          case "unset-area":
            return group(kind, slices[kind], (row) => ({ kind, customer: customer(row.workspaceId), ...row }));
          case "follow-up":
            return group(kind, slices[kind], (row) => ({
              kind,
              nextContactOn: row.nextContactOn,
              target: row.target.kind === "customer"
                ? { ...row.target, customer: customer(row.target.workspaceId) }
                : { ...row.target, firm: firms.get(row.target.supplierPartyId) ?? { label: null, ourCustomers: [], ourCustomerCount: 0, lastContact: null } },
            }));
        }
      }),
    };
  }
}

function group<Row>(
  kind: OperatorTaskKindRecord,
  slice: OperatorTaskSlice<Row> | undefined,
  map: (row: Row) => OperatorTaskRecord,
): OperatorTaskGroupView {
  return { kind, count: slice?.count ?? 0, items: (slice?.rows ?? []).map(map) };
}

/** 순서를 지키며 겹친 번호를 하나로 접는다. */
function union(...lists: readonly (readonly bigint[])[]): bigint[] {
  return [...new Set(lists.flat())];
}
