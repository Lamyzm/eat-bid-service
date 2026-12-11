/**
 * @module 책임: 운영자 이용권 use case가 쓰는 저장소 port와 내부 record·실패 타입을 소유한다(ADR 0089 결정 2). 자리 줄은 이용권 쓰기와
 * 같은 transaction에서 바뀌므로(ADR 0116 결정 1) 잠근 계정 창구가 자리 쓰기까지 함께 진다.
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

export type AccountPassGrantReasonRecord = "payment" | "pilot" | "free" | "correction";
export type AccountPassTerminationReasonRecord = "refund" | "correction" | "other";
export type AccountPassEventKindRecord = "migrated" | "granted" | "extended" | "canceled" | "terminated";

export interface StoredAccountPass {
  readonly accountPassId: bigint;
  readonly startsAt: Temporal.Instant;
  readonly endsAt: Temporal.Instant;
  readonly reason: AccountPassGrantReasonRecord;
  readonly payerName: string | null;
  readonly memo: string | null;
  readonly requestId: string | null;
  readonly createdAt: Temporal.Instant;
  // 비어 있으면 이용권 옮기기(ADR 0089 결정 8)가 만든 줄이다.
  readonly createdByPrincipalId: bigint | null;
  readonly canceledAt: Temporal.Instant | null;
}

export interface AccountPassEventRecord {
  readonly kind: AccountPassEventKindRecord;
  readonly accountPassId: bigint;
  readonly occurredAt: Temporal.Instant;
  readonly actorPrincipalId: bigint | null;
  readonly reason: AccountPassGrantReasonRecord | AccountPassTerminationReasonRecord | null;
  readonly payerName: string | null;
  readonly memo: string | null;
  readonly previousEndsAt: Temporal.Instant | null;
  readonly nextEndsAt: Temporal.Instant | null;
}

/** 계정 하나의 이용권 줄(취소한 줄 포함, 시작이 이른 것부터)과 기록(새것부터)이다. */
export interface AccountPassHistory {
  readonly workspaceId: bigint;
  readonly passes: readonly StoredAccountPass[];
  readonly events: readonly AccountPassEventRecord[];
}

/** 자리의 품목 칸이다. 품목 원자 하나이거나 "품목 제한 없음"(eaT `MN_TRMT_LMT_YN`의 `N`)이다(ADR 0072). */
export type SeatItemRecord =
  | { readonly kind: "atom"; readonly atom: AuctionItemAtom }
  | { readonly kind: "no-main-item-restriction" };

/** 운영자가 고른 자리다. 지역은 eaT 참가제한지역 code value이고, 품목은 의미로 받아 저장소가 code value로 바꾼다. */
export interface SeatTarget {
  readonly regionCodeValueId: bigint;
  readonly item: SeatItemRecord;
}

/** 체계를 확인한 자리다. 겹침 판정과 쓰기는 두 code value id로 한다. */
export interface ResolvedSeat extends SeatTarget {
  readonly itemCodeValueId: bigint;
}

/** 계정 하나의 자리 줄이다(끝난 줄과 빈 기간 포함). 새로 쓰는 줄은 `active`뿐이다(ADR 0116 결정 4). */
export interface StoredSeat extends ResolvedSeat {
  readonly marketSeatId: bigint;
  readonly region: { readonly code: string; readonly label: string | null };
  readonly startsAt: Temporal.Instant;
  readonly endsAt: Temporal.Instant;
}

/** 운영 고객 이름 규칙의 ①·②(운영자 이름, 없으면 대표 사업장의 eaT 상호)까지다. 둘 다 없으면 비어 있다. */
export interface SeatHolder {
  readonly workspaceId: bigint;
  readonly name: string | null;
}

/** 고른 자리와 기간이 겹치는 다른 줄이다. 주인이 같은 계정일 수도 있다 — 겹침 금지 제약은 계정을 가리지 않는다. */
export interface SeatConflict {
  readonly seat: ResolvedSeat;
  /** 그 지역 code의 가장 새 관측 이름이다. 연장처럼 화면이 자리를 고르지 않은 거절도 어느 칸인지 말하게 한다. */
  readonly regionLabel: string | null;
  readonly holder: SeatHolder;
  readonly holderEndsAt: Temporal.Instant;
}

/** 자리 변경 기록의 사유다. 이용권을 따라 바뀐 줄은 이용권 사유를 그대로 남기고, 자리만 바꾼 줄은 자리 사유를 남긴다. */
export type SeatChangeReasonRecord =
  | AccountPassGrantReasonRecord
  | AccountPassTerminationReasonRecord
  | "pass-canceled"
  | "seat-added"
  | SeatRemovalReasonRecord;

/** 쓰는 도중 자리 빼기의 사유다. 화면 말은 `고객 요청 · 정정 · 해지`다(seat-map §4.2). */
export type SeatRemovalReasonRecord = "customer-request" | "seat-correction" | "seat-termination";

export type SeatResolution =
  | { readonly kind: "resolved"; readonly seats: readonly ResolvedSeat[] }
  | { readonly kind: "region-not-eligibility-area"; readonly regionCodeValueId: bigint }
  | { readonly kind: "item-not-observed"; readonly item: SeatItemRecord };

export interface AccountPassActor {
  readonly principalId: bigint;
  readonly at: Temporal.Instant;
}

/**
 * 잠근 계정 하나의 쓰기 창구다. 읽은 `history`는 잠근 뒤의 값이라, use case가 그 위에서 내린 판단과 쓰기 사이에 다른 운영자가 끼어들지 못한다.
 */
export interface LockedAccountPasses {
  readonly history: AccountPassHistory;
  insert(input: {
    readonly kind: "granted" | "extended";
    readonly startsAt: Temporal.Instant;
    readonly endsAt: Temporal.Instant;
    readonly reason: AccountPassGrantReasonRecord;
    readonly payerName: string | null;
    readonly memo: string | null;
    readonly requestId: string | null;
    readonly actor: AccountPassActor;
  }): Promise<void>;
  cancel(input: { readonly accountPassId: bigint; readonly actor: AccountPassActor }): Promise<void>;
  /** 줄마다 끝을 고치고 줄마다 해지 기록을 남긴다. */
  terminate(input: {
    readonly changes: readonly { readonly accountPassId: bigint; readonly previousEndsAt: Temporal.Instant; readonly nextEndsAt: Temporal.Instant }[];
    readonly reason: AccountPassTerminationReasonRecord;
    readonly memo: string | null;
    readonly actor: AccountPassActor;
  }): Promise<void>;
  /** 잠근 뒤 읽은 이 계정의 자리 줄이다(시작이 이른 것부터). */
  readonly seats: readonly StoredSeat[];
  /** 고른 자리가 참가제한지역·품목 칸의 값인지 확인하고 code value id로 바꾼다. 같은 자리를 두 번 고르면 하나로 친다. */
  resolveSeats(targets: readonly SeatTarget[]): Promise<SeatResolution>;
  /**
   * 기간 `[startsAt, endsAt)`에 그 자리를 가진 줄을 미리 읽는다. `except`의 줄(늘릴 자기 줄)은 뺀다. 23P01 detail에는 주인이 없어 거절
   * 사유를 만들려면 쓰기 전에 읽어야 한다 — 그래도 동시에 들어온 쓰기를 막는 것은 제약이다(ADR 0116 결정 2).
   */
  seatConflicts(input: {
    readonly seats: readonly ResolvedSeat[];
    readonly startsAt: Temporal.Instant;
    readonly endsAt: Temporal.Instant;
    readonly except: readonly bigint[];
  }): Promise<readonly SeatConflict[]>;
  /** 자리마다 `active` 줄을 하나씩 쓰고 `activated` 기록을 남긴다. 우선 시작 시각은 기간 시작이다. */
  openSeats(input: {
    readonly seats: readonly ResolvedSeat[];
    readonly startsAt: Temporal.Instant;
    readonly endsAt: Temporal.Instant;
    readonly reason: SeatChangeReasonRecord;
    readonly memo: string | null;
    readonly actor: AccountPassActor;
  }): Promise<void>;
  /** 자리 줄의 끝을 고치고 줄마다 기록을 남긴다. 늘리면 `extended`, 줄이면 `revoked`, 이용권 취소를 따라 줄이면 `corrected`다. */
  moveSeatEnds(input: {
    readonly changes: readonly { readonly marketSeatId: bigint; readonly previousEndsAt: Temporal.Instant; readonly nextEndsAt: Temporal.Instant }[];
    readonly kind: "extended" | "revoked" | "corrected";
    readonly reason: SeatChangeReasonRecord;
    readonly memo: string | null;
    readonly actor: AccountPassActor;
  }): Promise<void>;
}

/**
 * 쓰기는 계정 행을 `FOR UPDATE`로 잠근 한 transaction 안에서 한다. 일괄 연장도 계정 여럿을 번호 순으로 잠근 한 transaction이다 — 순서를
 * 고정해야 두 운영자의 일괄 연장이 서로를 기다리며 멈추지 않는다. 겹침 금지 exclusion 제약은 잠금이 빠졌을 때의 마지막 방어선이다.
 */
export interface AccountPassStore {
  /** 계정이 없으면 `null`이다. */
  read(workspaceId: bigint): Promise<AccountPassHistory | null>;
  /** 계정이 없으면 `null`이다. 잠그지 않는 읽기다. */
  readSeats(workspaceId: bigint): Promise<readonly StoredSeat[] | null>;
  /** 깨진 transaction 밖에서, 경합으로 잃은 자리의 지금 주인을 다시 읽는다. */
  seatConflicts(input: { readonly seats: readonly ResolvedSeat[]; readonly startsAt: Temporal.Instant; readonly endsAt: Temporal.Instant; readonly except: readonly bigint[] }): Promise<readonly SeatConflict[]>;
  /**
   * 없는 계정은 map에 빠진다. `work`가 던지면 모든 쓰기가 되돌려진다. 미리 읽은 뒤 끼어든 쓰기로 겹침 금지 제약이 깨지면
   * `SeatTakenInRace`를 던진다 — 그 transaction의 이용권 줄도 함께 되돌려진다.
   */
  change<A>(
    workspaceIds: readonly bigint[],
    work: (locked: ReadonlyMap<bigint, LockedAccountPasses>) => Promise<A>,
  ): Promise<A>;
}

/**
 * 값을 줄지 정하는 판정의 읽기 창구다(ADR 0089 결정 1). 운영자 쓰기 port와 나눈 이유는 값 경로가 잠금·기록 쓰기에 닿을 이유가 없어서다.
 */
export interface AccountPassReader {
  /** 그 시각을 품는 취소되지 않은 이용권 줄이 있는가. 해지로 비운 줄(시작 = 끝)은 아무 시각도 품지 않는다. */
  holdsActivePass(input: { readonly workspaceId: bigint; readonly at: Temporal.Instant }): Promise<boolean>;
}

export class AccountPassUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Account pass store is unavailable", { cause });
    this.name = "AccountPassUnavailable";
  }
}

export class AccountPassWorkspaceNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Account pass workspace not found");
    this.name = "AccountPassWorkspaceNotFound";
  }
}

/**
 * 미리 읽은 뒤 다른 운영자가 같은 자리를 먼저 써 겹침 금지 제약(`market_seat_no_overlap`)이 깨졌다. transaction은 이미 되돌려졌다.
 * 계정 하나의 command는 바깥에서 주인을 다시 읽어 `seat-taken`으로 답하고, 일괄 연장은 묶음 전체가 실패한다(ADR 0116 결정 2).
 */
export class SeatTakenInRace extends Error {
  constructor(
    readonly attempt: { readonly seats: readonly ResolvedSeat[]; readonly startsAt: Temporal.Instant; readonly endsAt: Temporal.Instant; readonly except: readonly bigint[] },
    cause: unknown,
  ) {
    super("Market seat was taken by a concurrent write", { cause });
    this.name = "SeatTakenInRace";
  }
}
