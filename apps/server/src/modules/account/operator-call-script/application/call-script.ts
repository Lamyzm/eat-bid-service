/**
 * @module 책임: 운영자가 통화하면서 보는 글의 지금 판을 읽고, 두 사람이 함께 고칠 때 나중 사람이 앞사람의 글을 덮어쓰지 않게 저장하는 use case와 그
 * port를 소유한다(ADR 0158).
 */
import type { OperatorCallScript } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";

export interface CallScriptRecord {
  readonly changeId: bigint;
  readonly script: OperatorCallScript;
  readonly changedAt: Temporal.Instant;
  readonly changedByPrincipalId: bigint;
}

export interface CallScriptStore {
  lock(transaction: TransactionHandle): Promise<void>;
  /** 마지막에 저장한 글이다. 저장한 적이 없으면 null이다. */
  current(transaction: TransactionHandle): Promise<CallScriptRecord | null>;
  add(transaction: TransactionHandle, input: Omit<CallScriptRecord, "changeId">): Promise<bigint>;
}

/** 저장소에 닿지 못했거나 저장된 글을 읽을 수 없다. 글이 없는 것으로 답하지 않는다. */
export class CallScriptUnavailable extends Error {
  constructor(cause: unknown) {
    super("Call script store is unavailable", { cause });
    this.name = "CallScriptUnavailable";
  }
}

export interface SaveOutcome {
  /** `changed-meanwhile`이면 저장하지 않았고 `current`는 다른 사람이 먼저 저장한 글이다. */
  readonly kind: "saved" | "changed-meanwhile";
  readonly current: CallScriptRecord;
}

export class CallScripts {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly store: CallScriptStore,
    private readonly clock: Clock,
  ) {}

  read(): Effect.Effect<CallScriptRecord | null, CallScriptUnavailable> {
    return this.attempt((transaction) => this.store.current(transaction));
  }

  save(input: {
    readonly basedOnChangeId: bigint | null;
    readonly script: OperatorCallScript;
    readonly principalId: bigint;
  }): Effect.Effect<SaveOutcome, CallScriptUnavailable> {
    return this.attempt(async (transaction) => {
      await this.store.lock(transaction);
      const current = await this.store.current(transaction);
      if (current !== null && current.changeId !== input.basedOnChangeId) return { kind: "changed-meanwhile", current };
      const saved = { script: input.script, changedAt: this.clock.now(), changedByPrincipalId: input.principalId };
      return { kind: "saved", current: { ...saved, changeId: await this.store.add(transaction, saved) } };
    });
  }

  private attempt<A>(run: (transaction: TransactionHandle) => Promise<A>): Effect.Effect<A, CallScriptUnavailable> {
    return Effect.tryPromise({ try: () => this.unitOfWork.run(run), catch: (cause) => new CallScriptUnavailable(cause) });
  }
}
