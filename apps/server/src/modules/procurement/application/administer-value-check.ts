/**
 * @module 책임: 운영자가 확인 대상 업체를 넣고 빼고 그 계산 상태를 읽는 use case와 상태 판정을 소유한다(ADR 0090 결정 8).
 *
 * 서버는 줄만 쓰고 Argo를 내지 않는다 — 5분 예약(`value-check-replay`)이 아직 계산하지 않은 줄을 집는다. 사업자번호 → 업체 대조는 등록
 * 사업자와 같은 규칙 하나(`registered-business-queries.ts`)를 쓴다. 인가(운영자인가)는 controller의 guard가 진다.
 */
import { Effect } from "effect";
import type { Clock, Temporal } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import type { BusinessNumberSupplierReader } from "../../account/application/registered-business-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import type {
  ValueCheckPeriodMonths,
  ValueCheckRunRecord,
  ValueCheckStore,
  ValueCheckTargetRecord,
} from "./value-check-store";

/** 확인 중인 줄 목록 상한이다. 공개 계약의 목록 상한과 같다. */
export const MAX_VALUE_CHECK_TARGETS = 200;

/** 까닭이 공백뿐이다. 명령 형식 오류(400)다. */
export class ValueCheckReasonBlank extends Error {
  constructor() {
    super("Value check reason is blank");
    this.name = "ValueCheckReasonBlank";
  }
}

type Failure = ProcurementDependencyUnavailable | ValueCheckReasonBlank;

export type ValueCheckStatus =
  | { readonly kind: "pending" }
  | { readonly kind: "computing"; readonly startedAt: Temporal.Instant }
  | { readonly kind: "done"; readonly startedAt: Temporal.Instant; readonly finishedAt: Temporal.Instant }
  | { readonly kind: "failed"; readonly startedAt: Temporal.Instant; readonly failureCategory: string };

export interface ValueCheckTargetView extends Omit<ValueCheckTargetRecord, "lastRun" | "inActiveScore"> {
  readonly status: ValueCheckStatus;
}

export type ValueCheckRejection =
  | { readonly reason: "business-not-observed" }
  | { readonly reason: "business-evidence-conflict" }
  | { readonly reason: "already-checking"; readonly valueCheckTargetId: bigint }
  | { readonly reason: "not-checking" };

export type ValueCheckOutcome =
  | { readonly kind: "added"; readonly target: ValueCheckTargetView }
  | { readonly kind: "removed"; readonly removedAt: Temporal.Instant }
  | { readonly kind: "rejected"; readonly rejection: ValueCheckRejection };

/**
 * 마지막 계산 build와 활성 성적에서 상태를 정한다. 활성 성적에 줄이 있으면 끝이다 — 그 줄을 계산한 build가 뒤 build로 물려 있어도 줄은
 * 옮겨져 공개 중이다. 실패한 줄은 DB 일시 오류면 몇 회차 안에 다시 집히고, 계산 오류면 같은 달에 다시 집히지 않는다(dataplane
 * `value_check/pending.py`). 계산은 끝났지만 아직 활성 성적에 없는 줄은 없어야 하므로(활성화와 줄 옮기기가 한 build다) 그때는 대기로
 * 보이고 다음 예약이 다시 집는다.
 */
export function valueCheckStatusOf(lastRun: ValueCheckRunRecord | null, inActiveScore: boolean): ValueCheckStatus {
  if (lastRun !== null && inActiveScore && lastRun.activatedAt !== null) {
    return { kind: "done", startedAt: lastRun.startedAt, finishedAt: lastRun.activatedAt };
  }
  if (lastRun === null) return { kind: "pending" };
  if (lastRun.status === "building" || lastRun.status === "verified") return { kind: "computing", startedAt: lastRun.startedAt };
  if (lastRun.status === "failed") {
    return { kind: "failed", startedAt: lastRun.startedAt, failureCategory: lastRun.failureCategory ?? "UNKNOWN" };
  }
  return { kind: "pending" };
}

function viewOf(record: ValueCheckTargetRecord): ValueCheckTargetView {
  const { lastRun, inActiveScore, ...rest } = record;
  return { ...rest, status: valueCheckStatusOf(lastRun, inActiveScore) };
}

/** 앞뒤 공백을 걷은 까닭이다. 계약은 portable이라 trim을 갖지 않는다. */
export function normalizedReason(reason: string): string | null {
  const trimmed = reason.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export class AdministerValueCheck {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly suppliers: BusinessNumberSupplierReader,
    private readonly targets: ValueCheckStore,
    private readonly clock: Clock,
  ) {}

  list(): Effect.Effect<
    { readonly targets: readonly ValueCheckTargetView[]; readonly asOf: Temporal.Instant },
    ProcurementDependencyUnavailable
  > {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.unitOfWork.run(async (transaction) => ({
        targets: (await this.targets.listActive(transaction, MAX_VALUE_CHECK_TARGETS)).map(viewOf),
        asOf,
      })),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }

  /**
   * 번호 대조·같은 업체의 확인 중인 줄 확인·쓰기를 한 transaction에서 한다. 동시에 두 요청이 같은 업체를 넣으면 부분 unique가 둘째 쓰기를
   * 막는다(그때는 저장소 장애로 503이 나고 운영자가 다시 누르면 `already-checking`을 받는다).
   */
  add(input: {
    readonly businessNumber: string;
    readonly reason: string;
    readonly periodMonths?: ValueCheckPeriodMonths;
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<ValueCheckOutcome, Failure> {
    const at = this.clock.now();
    return this.run(async (transaction) => {
      const reason = normalizedReason(input.reason);
      // 계약이 빈 글을 막지만 공백만인 글은 지나온다. 공백만인 까닭은 까닭이 없는 것과 같다.
      if (reason === null) throw new ValueCheckReasonBlank();
      const supplier = await this.suppliers.supplierOf(transaction, input.businessNumber);
      if (supplier.kind === "unobserved") return rejected({ reason: "business-not-observed" });
      if (supplier.kind === "evidence-conflict") return rejected({ reason: "business-evidence-conflict" });
      const existing = await this.targets.findActiveByParty(transaction, supplier.supplierPartyId);
      if (existing !== null) return rejected({ reason: "already-checking", valueCheckTargetId: existing });
      const id = await this.targets.add(transaction, {
        businessNumber: input.businessNumber,
        supplierPartyId: supplier.supplierPartyId,
        reason,
        // 기간을 보내지 않으면(옛 web, 다시 계산하기) 저장소가 그 업체의 마지막 기간을 잇는다.
        periodMonths: input.periodMonths ?? null,
        actorPrincipalId: input.actorPrincipalId,
        at,
      });
      const view = (await this.targets.listActive(transaction, MAX_VALUE_CHECK_TARGETS))
        .find((entry) => entry.valueCheckTargetId === id);
      // 같은 transaction에서 방금 쓴 줄이라 반드시 있다. 없으면 저장소 계약 위반이다.
      if (view === undefined) throw new Error("넣은 확인 대상을 같은 transaction에서 다시 읽지 못했다");
      return { kind: "added", target: viewOf(view) };
    });
  }

  remove(input: { readonly valueCheckTargetId: bigint; readonly actorPrincipalId: bigint }): Effect.Effect<ValueCheckOutcome, Failure> {
    const at = this.clock.now();
    return this.run(async (transaction) => {
      const removed = await this.targets.remove(transaction, { ...input, at });
      return removed ? { kind: "removed", removedAt: at } : rejected({ reason: "not-checking" });
    });
  }

  private run(
    work: (transaction: TransactionHandle) => Promise<ValueCheckOutcome>,
  ): Effect.Effect<ValueCheckOutcome, Failure> {
    return Effect.tryPromise({
      try: () => this.unitOfWork.run(work),
      catch: (cause) => cause instanceof ValueCheckReasonBlank ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }
}

function rejected(rejection: ValueCheckRejection): ValueCheckOutcome {
  return { kind: "rejected", rejection };
}
