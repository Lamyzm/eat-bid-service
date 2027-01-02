/**
 * @module 책임: 업체 한 곳 운영 판을 읽고(우리 고객·영업 안 함 이력·운영자가 적은 전화번호·업체 점검 사유) `영업 안 함`과 전화번호를 쓰는 use case와
 * 그 port를 소유한다(ADR 0094 결정 2·3, admin-ia spec §1.4·§3, #712).
 *
 * 왜 `영업 안 함`을 켜면 다시 연락할 날을 같은 거래로 비우는가: 켠 업체는 할 일 다시 연락에서 빠진다. 날을 남겨 두면 끈 날 묵은 약속이 지난 날로
 * 한꺼번에 되살아난다. 그래서 켜는 줄과 날 비우기 줄을 연락 기록과 같은 업체 잠금 아래 한 거래로 쓴다 — 동시에 남긴 기록이 새 날을 다시 잡지 못한다.
 */
import type { OperatorFirmPhoneSource } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { AccountDependencyUnavailable } from "./account-repository";
import type { OperatorCustomerNameRecord } from "./operator-customer-reader";
import type { SharedStandingRecord } from "./operator-shared-customers";

export type OperatorFirmDeclineChangeRecord =
  | {
    readonly declined: true;
    readonly reason: string;
    readonly changedAt: Temporal.Instant;
    readonly changedByPrincipalId: bigint;
  }
  | { readonly declined: false; readonly changedAt: Temporal.Instant; readonly changedByPrincipalId: bigint };

export interface OperatorFirmPhoneRecord {
  readonly phoneNumber: string;
  readonly updatedAt: Temporal.Instant;
}

export interface OperatorFirmPhoneInput {
  readonly phoneNumber: string;
  readonly source: OperatorFirmPhoneSource | null;
}

/** 화면에 보이던 번호를 적은 시각이다. 번호가 없던 화면은 null, 무엇을 보고 눌렀는지 보내지 않은 요청은 undefined다. */
export type SeenFirmPhone = Temporal.Instant | null | undefined;

/** 업체에 매인 운영 사실이다. 우리 고객은 이용권 판정이 필요해 use case가 따로 붙인다. */
export interface OperatorFirmSalesRow {
  readonly supplierPartyId: bigint;
  readonly label: string | null;
  readonly businessNumber: string | null;
  readonly region: string | null;
  /** 최근 순이다. 첫 줄이 지금 값이다. */
  readonly declineChanges: readonly OperatorFirmDeclineChangeRecord[];
  readonly phone: OperatorFirmPhoneRecord | null;
  readonly valueCheckReason: string | null;
}

export type OperatorFirmDeclineInput =
  | { readonly declined: true; readonly reason: string }
  | { readonly declined: false };

export interface OperatorFirmSalesStore {
  /** 업체(`core.supplier_party`)가 없으면 null이다. */
  read(supplierPartyId: bigint, declineLimit: number): Promise<OperatorFirmSalesRow | null>;
  /**
   * 업체를 연락 기록과 같은 잠금으로 잡고 지금 값과 다를 때만 한 줄을 남긴다. 켜는 줄이면 같은 거래로 다시 연락할 날을 비우고(잡힌 날이
   * 있을 때만), 연락할 업체 목록과 맡은 사람에서도 뺀다(ADR 0158 결정 5).
   * 업체가 없으면 false다.
   */
  setDecline(supplierPartyId: bigint, input: OperatorFirmDeclineInput, actorPrincipalId: bigint): Promise<boolean>;
  /**
   * 그 출처의 칸에 적고 전화에 쓸 번호로 고른다(ADR 0160). 얻은 곳을 모르면 모른다고 적는다 — 앞 번호의 얻은 곳을 새 번호에 물려주지 않는다. `seen`이 지금
   * 고른 번호와 다르면 쓰지 않는다. 다만 고른 번호가 저장하려는 번호와 같으면 덮을 것이 없어 그대로 쓴다. 업체가 없으면 false다.
   */
  setPhone(supplierPartyId: bigint, input: OperatorFirmPhoneInput, actorPrincipalId: bigint, seen?: SeenFirmPhone): Promise<boolean>;
  /** 고른 번호를 지운다. 이미 없으면 그대로고, `seen`이 고른 번호와 다르면 지우지 않는다. 업체가 없으면 false다. */
  clearPhone(supplierPartyId: bigint, seen?: SeenFirmPhone): Promise<boolean>;
}

/** 업체의 우리 고객 한 명이다. 새 고객은 기간이 없어 `endsAt`이 null이다. */
export interface OperatorFirmCustomerRecord {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
  readonly standing: SharedStandingRecord;
  readonly endsAt: Temporal.Instant | null;
}

/** 업체의 우리 고객이다(spec §3). 세는 고객과 그 상태·만료 끝은 함께 넣은 고객과 같은 판정에서 온다. */
export interface OperatorFirmCustomerSource {
  ourCustomers(supplierPartyId: bigint, asOf: Temporal.Instant, limit: number): Promise<{
    readonly customers: readonly OperatorFirmCustomerRecord[];
    readonly count: number;
  }>;
}

export interface OperatorFirmView extends OperatorFirmSalesRow {
  readonly asOf: Temporal.Instant;
  readonly ourCustomers: readonly OperatorFirmCustomerRecord[];
  readonly ourCustomerCount: number;
}

export class OperatorFirmNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Operator firm was not found");
    this.name = "OperatorFirmNotFound";
  }
}

// 계약 `maxOperatorFirmDeclineChanges`·`maxOperatorFirmCustomers`와 같은 값이다.
const DECLINE_CHANGE_LIMIT = 50;
const OUR_CUSTOMER_LIMIT = 20;

type FirmEffect = Effect.Effect<OperatorFirmView, AccountDependencyUnavailable | OperatorFirmNotFound>;

export class OperatorFirmSales {
  constructor(
    private readonly store: OperatorFirmSalesStore,
    private readonly customers: OperatorFirmCustomerSource,
    private readonly clock: Clock,
  ) {}

  read(supplierPartyId: bigint): FirmEffect {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: async () => {
        const row = await this.store.read(supplierPartyId, DECLINE_CHANGE_LIMIT);
        if (row === null) return null;
        const ours = await this.customers.ourCustomers(supplierPartyId, asOf, OUR_CUSTOMER_LIMIT);
        return { ...row, asOf, ourCustomers: ours.customers, ourCustomerCount: ours.count };
      },
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((view) => view === null ? Effect.fail(new OperatorFirmNotFound()) : Effect.succeed(view)));
  }

  /** 쓴 뒤의 판을 다시 읽어 돌려준다. 화면이 지금 값과 이력을 한 응답으로 그린다. */
  setDecline(supplierPartyId: bigint, input: OperatorFirmDeclineInput, actorPrincipalId: bigint): FirmEffect {
    return this.write(() => this.store.setDecline(supplierPartyId, input, actorPrincipalId), supplierPartyId);
  }

  /** 돌려준 판의 번호가 보낸 번호와 다르면 그사이 다른 운영자가 바꿔 저장하지 않은 것이다. */
  setPhone(supplierPartyId: bigint, input: OperatorFirmPhoneInput, actorPrincipalId: bigint, seen?: SeenFirmPhone): FirmEffect {
    return this.write(() => this.store.setPhone(supplierPartyId, input, actorPrincipalId, seen), supplierPartyId);
  }

  /** 돌려준 판에 번호가 남아 있으면 그사이 다른 운영자가 바꿔 지우지 않은 것이다. */
  clearPhone(supplierPartyId: bigint, seen?: SeenFirmPhone): FirmEffect {
    return this.write(() => this.store.clearPhone(supplierPartyId, seen), supplierPartyId);
  }

  private write(command: () => Promise<boolean>, supplierPartyId: bigint): FirmEffect {
    return Effect.tryPromise({ try: command, catch: (cause) => new AccountDependencyUnavailable(cause) })
      .pipe(Effect.flatMap((found) => found ? this.read(supplierPartyId) : Effect.fail(new OperatorFirmNotFound())));
  }
}
