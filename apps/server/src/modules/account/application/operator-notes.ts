/**
 * @module 책임: 운영자가 고객 또는 업체 하나의 연락 기록 판을 읽고, 기록을 남기며(다시 연락할 날 고르기 규칙 포함), 기록을 가리는 use case와
 * 그 port를 소유한다(ADR 0094 결정 2·3, admin-ia spec §1.3·§2, #695).
 *
 * 왜 날 고르기 규칙이 서버에 있는가: 지금 날이 오늘이거나 지났는데 `그대로`로 남기면 지난 약속이 기록 한 줄에 묻혀 사라진다. 화면만 막으면 다른
 * 화면(업체 판, 할 일)이나 오래된 탭이 그 규칙을 비켜 간다. 그래서 판단은 잠근 대상의 지금 값으로 저장소 거래 안에서 하고, 여기서는 그 결과를
 * 오류로 옮긴다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { AccountDependencyUnavailable } from "./account-repository";

const KST = "Asia/Seoul";

/** 기록의 대상이다. 고객 기록과 업체 기록은 합치지 않는다 — 대상마다 따로 읽고 따로 쓴다. */
export type OperatorNoteTarget =
  | { readonly kind: "customer"; readonly workspaceId: bigint }
  | { readonly kind: "firm"; readonly supplierPartyId: bigint };

export type OperatorNoteChannelRecord = "phone" | "message" | "memo";

export interface OperatorNoteRecord {
  readonly noteId: bigint;
  readonly channel: OperatorNoteChannelRecord;
  readonly body: string;
  readonly writtenAt: Temporal.Instant;
  readonly writtenByPrincipalId: bigint;
  /** 같은 거래에서 날을 바꿨으면 바꾼 날이다(`null` = 날 비우기). 바꾸지 않았으면 `unchanged`다. */
  readonly followUp: { readonly changed: false } | { readonly changed: true; readonly nextContactOn: Temporal.PlainDate | null };
}

export interface OperatorRetractedNoteRecord {
  readonly noteId: bigint;
  readonly channel: OperatorNoteChannelRecord;
  readonly writtenAt: Temporal.Instant;
  readonly writtenByPrincipalId: bigint;
  readonly retractedAt: Temporal.Instant;
  readonly retractedByPrincipalId: bigint;
}

export interface OperatorNoteBoardRow {
  // 최근 순이다.
  readonly items: readonly OperatorNoteRecord[];
  readonly retracted: readonly OperatorRetractedNoteRecord[];
  readonly nextContactOn: Temporal.PlainDate | null;
}

export type OperatorFollowUpChoiceRecord =
  | { readonly kind: "keep" }
  | { readonly kind: "clear" }
  | { readonly kind: "set"; readonly on: Temporal.PlainDate };

export interface AddOperatorNoteInput {
  readonly target: OperatorNoteTarget;
  readonly requestId: string;
  readonly channel: OperatorNoteChannelRecord;
  readonly body: string;
  readonly followUp: OperatorFollowUpChoiceRecord;
  readonly actorPrincipalId: bigint;
  /** 날 고르기 규칙의 오늘(KST)이다. 저장소는 이 날짜로만 판단한다 — DB 시계의 날짜와 응답의 `today`가 갈리지 않게 한다. */
  readonly today: Temporal.PlainDate;
}

export type AddOperatorNoteResult =
  | { readonly kind: "added" }
  | { readonly kind: "not-found" }
  /** 지금 날이 오늘이거나 지났는데 `keep`을 골랐다. */
  | { readonly kind: "follow-up-required" }
  /** 같은 요청 번호로 다른 대상에 남긴 기록이 있다. */
  | { readonly kind: "request-conflict" }
  /** `영업 안 함`이 켜진 업체에 새 날을 골랐다(#712). */
  | { readonly kind: "declined" };

export interface OperatorNoteStore {
  /** 대상이 없으면 null이다. 고객은 계정, 업체는 `core.supplier_party` 행이 있어야 한다. */
  read(target: OperatorNoteTarget, limit: number): Promise<OperatorNoteBoardRow | null>;
  /**
   * 대상을 잠그고 지금 날을 읽은 뒤 기록 한 줄과(날이 바뀌면) 날 변경 한 줄을 한 거래로 남긴다. 같은 요청 번호가 이미 같은 대상에 있으면
   * 아무것도 쓰지 않고 `added`다(다시 보내도 한 줄).
   */
  add(input: AddOperatorNoteInput): Promise<AddOperatorNoteResult>;
  /** 글을 숨긴다. 이미 숨겼으면 그대로 둔다. 기록이 없으면 null, 있으면 그 기록의 대상이다. */
  retract(noteId: bigint, actorPrincipalId: bigint): Promise<OperatorNoteTarget | null>;
}

export interface OperatorNoteBoardView extends OperatorNoteBoardRow {
  readonly today: Temporal.PlainDate;
  readonly asOf: Temporal.Instant;
}

export class OperatorNoteTargetNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Operator note target was not found");
    this.name = "OperatorNoteTargetNotFound";
  }
}

/** 지금 날이 오늘이거나 지났는데 새 날이나 날 비우기(`정하지 않음`)를 고르지 않았다. 지난 날을 새 날로 고른 것도 여기다. */
export class OperatorFollowUpChoiceRequired extends Error {
  readonly code = "FOLLOW_UP_CHOICE_REQUIRED" as const;

  constructor() {
    super("A new follow-up date or an end of follow-up must be chosen");
    this.name = "OperatorFollowUpChoiceRequired";
  }
}

/** `영업 안 함`이 켜진 업체에는 다시 연락할 날을 잡지 않는다. 날을 잡으려면 먼저 끈다(spec §3). */
export class OperatorFirmDeclinedFollowUp extends Error {
  readonly code = "FIRM_DECLINED" as const;

  constructor() {
    super("A follow-up date cannot be set while the firm is declined");
    this.name = "OperatorFirmDeclinedFollowUp";
  }
}

export class OperatorNoteRequestConflict extends Error {
  readonly code = "REQUEST_CONFLICT" as const;

  constructor() {
    super("The request id was already used for another target");
    this.name = "OperatorNoteRequestConflict";
  }
}

// 한 대상의 기록은 사람이 손으로 남기는 줄이라 작다. 그래도 응답 크기를 열어 두지 않는다. 계약 `maxOperatorNotes`와 같은 값이다.
export const maxOperatorNotes = 200;

export class OperatorNotes {
  constructor(
    private readonly store: OperatorNoteStore,
    private readonly clock: Clock,
  ) {}

  read(target: OperatorNoteTarget): Effect.Effect<OperatorNoteBoardView, AccountDependencyUnavailable | OperatorNoteTargetNotFound> {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.store.read(target, maxOperatorNotes),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((row) => row === null
      ? Effect.fail(new OperatorNoteTargetNotFound())
      : Effect.succeed({ ...row, today: asOf.toZonedDateTimeISO(KST).toPlainDate(), asOf })));
  }

  /** 남긴 뒤의 판을 다시 읽어 돌려준다. 화면이 새 줄과 바뀐 날을 한 응답으로 그린다. */
  add(input: Omit<AddOperatorNoteInput, "today">): Effect.Effect<
    OperatorNoteBoardView,
    AccountDependencyUnavailable | OperatorNoteTargetNotFound | OperatorFollowUpChoiceRequired | OperatorNoteRequestConflict
    | OperatorFirmDeclinedFollowUp
  > {
    const today = this.clock.now().toZonedDateTimeISO(KST).toPlainDate();
    // 오늘이나 지난 날을 새 날로 고르는 것은 지금 값과 무관하게 틀렸다 — 오늘로 다시 잡으면 오늘 잡힌 날을 `그대로` 둔 것과 같아
    // 고르기 규칙을 비켜 간다. 잠그기 전에 거른다.
    if (input.followUp.kind === "set" && input.followUp.on.until(today).days >= 0) {
      return Effect.fail(new OperatorFollowUpChoiceRequired());
    }
    return Effect.tryPromise({
      try: () => this.store.add({ ...input, today }),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((result): Effect.Effect<
      OperatorNoteBoardView,
      AccountDependencyUnavailable | OperatorNoteTargetNotFound | OperatorFollowUpChoiceRequired | OperatorNoteRequestConflict
    | OperatorFirmDeclinedFollowUp
    > => {
      switch (result.kind) {
        case "not-found":
          return Effect.fail(new OperatorNoteTargetNotFound());
        case "follow-up-required":
          return Effect.fail(new OperatorFollowUpChoiceRequired());
        case "request-conflict":
          return Effect.fail(new OperatorNoteRequestConflict());
        case "declined":
          return Effect.fail(new OperatorFirmDeclinedFollowUp());
        case "added":
          return this.read(input.target);
      }
    }));
  }

  /** 숨긴 뒤 그 기록 대상의 판을 돌려준다. */
  retract(input: { readonly noteId: bigint; readonly actorPrincipalId: bigint }): Effect.Effect<
    OperatorNoteBoardView,
    AccountDependencyUnavailable | OperatorNoteTargetNotFound
  > {
    return Effect.tryPromise({
      try: () => this.store.retract(input.noteId, input.actorPrincipalId),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((target) => target === null ? Effect.fail(new OperatorNoteTargetNotFound()) : this.read(target)));
  }
}
