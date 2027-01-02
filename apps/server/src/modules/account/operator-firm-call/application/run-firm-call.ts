/**
 * @module 책임: 업체와의 통화를 시작하고, 나가고, 결과를 한 번만 남기는 use case를 소유한다(ADR 0158).
 *
 * 두 사람이 같은 업체에 동시에 전화하지 않게 업체를 잠그고 판정한다. 결과 하나가 여러 표를 바꾸므로 한 거래로 쓴다. 절반만 남으면 거절한 업체가 목록에
 * 그대로 있어 다시 전화하게 된다.
 */
import type { OperatorCallDifficulty, OperatorCallResult } from "@eatbid/contracts";
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { kstDateOf, type KstDate } from "../../../procurement/domain/kst-day";
import { CALL_RESULT_EFFECTS, holderAt, liveCallAt } from "../domain/call-rules";
import { FirmCallTargetNotFound, firmCallFailure, NextContactNotLater, type FirmCallFailure } from "./firm-call-failures";
import type { FirmCallReader } from "./firm-call-reader";
import type { FirmCallStore } from "./firm-call-store";
import type { SeatCustomer, SeatCustomers } from "./seat-customers";

const DECLINE_REASON = "전화 거절";

export type StartOutcome =
  | { readonly kind: "started"; readonly callId: bigint }
  | { readonly kind: "seat-taken"; readonly customers: readonly SeatCustomer[] }
  | { readonly kind: "declined" }
  | { readonly kind: "on-call"; readonly principalId: bigint }
  | { readonly kind: "held-by-other"; readonly principalId: bigint; readonly throughOn: KstDate }
  | { readonly kind: "no-phone" }
  | { readonly kind: "full" };

export interface RecordInput {
  readonly callId: bigint;
  readonly principalId: bigint;
  readonly result: OperatorCallResult;
  readonly difficulties: readonly OperatorCallDifficulty[];
  readonly memo: string | null;
  /** 거절한 업체면 늘 null이다. */
  readonly nextContactOn: KstDate | null;
}

export type RecordOutcome =
  | { readonly kind: "recorded" }
  | { readonly kind: "already-recorded"; readonly result: OperatorCallResult }
  | { readonly kind: "declined" };

const isAfter = (at: Temporal.Instant | null, than: Temporal.Instant) => at !== null && Temporal.Instant.compare(at, than) > 0;

export class RunFirmCall {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly reader: FirmCallReader,
    private readonly store: FirmCallStore,
    private readonly seats: SeatCustomers,
    private readonly clock: Clock,
    private readonly listLimit: number,
  ) {}

  start(input: {
    readonly supplierPartyId: bigint;
    readonly principalId: bigint;
    readonly seatConfirmed: boolean;
  }): Effect.Effect<StartOutcome, FirmCallFailure> {
    return this.attempt(async () => {
      const customers = input.seatConfirmed ? [] : await this.seats.beforeAdding(input.supplierPartyId);
      if (customers.length > 0) return { kind: "seat-taken", customers };
      return this.unitOfWork.run(async (transaction): Promise<StartOutcome> => {
        await this.store.lockOperator(transaction, input.principalId);
        await this.store.lockFirm(transaction, input.supplierPartyId);
        const state = (await this.reader.states(transaction, [input.supplierPartyId])).get(input.supplierPartyId);
        if (state === undefined) throw new FirmCallTargetNotFound();
        // 잠금을 기다린 뒤의 시각이다. 기다리기 전 시각으로 가르면 그사이 시작한 통화보다 앞선 시각으로 닫게 된다.
        const at = this.clock.now();
        const live = liveCallAt(state.openCall, at);
        // 창을 둘 열었거나 답을 받지 못해 다시 보낸 것이다. 통화를 하나 더 만들지 않는다.
        if (live?.principalId === input.principalId) return { kind: "started", callId: live.callId };
        if (live !== null) return { kind: "on-call", principalId: live.principalId };
        if (state.declined) return { kind: "declined" };
        const holder = holderAt(state.hold, at);
        if (holder !== null && holder.principalId !== input.principalId) return { kind: "held-by-other", ...holder };
        if (state.phone === null) return { kind: "no-phone" };

        const write = { supplierPartyId: input.supplierPartyId, principalId: input.principalId, at };
        if (!state.inList) {
          await this.store.lockList(transaction);
          // 시작하지 못할 통화 때문에 내가 하던 통화를 닫지 않게, 닫기 전에 센다.
          if ((await this.reader.listedFirmIds(transaction)).length >= this.listLimit) return { kind: "full" };
        }
        await this.store.closeOpenCalls(transaction, write);
        if (!state.inList) await this.store.addToList(transaction, write);
        await this.store.hold(transaction, write);
        return { kind: "started", callId: await this.store.startCall(transaction, { ...write, phoneSource: state.phone.source.kind }) };
      });
    });
  }

  leave(input: { readonly callId: bigint; readonly principalId: bigint }): Effect.Effect<void, FirmCallFailure> {
    return this.attempt(() => this.unitOfWork.run(async (transaction) => {
      if (await this.store.ownCall(transaction, input.callId, input.principalId) === null) throw new FirmCallTargetNotFound();
      await this.store.leaveCall(transaction, input.callId, this.clock.now());
    }));
  }

  record(input: RecordInput): Effect.Effect<RecordOutcome, FirmCallFailure> {
    return this.attempt(async () => {
      if (input.nextContactOn !== null && input.nextContactOn <= kstDateOf(this.clock.now())) throw new NextContactNotLater();
      return this.unitOfWork.run(async (transaction): Promise<RecordOutcome> => {
        const found = await this.store.ownCall(transaction, input.callId, input.principalId);
        if (found === null) throw new FirmCallTargetNotFound();
        const { supplierPartyId, startedAt, phoneSource } = found;
        await this.store.lockFirm(transaction, supplierPartyId);
        // 잠금을 기다리는 사이 같은 결과가 먼저 들어왔을 수 있어 잠근 뒤에 다시 읽는다.
        const call = await this.store.ownCall(transaction, input.callId, input.principalId);
        if (call !== null && call.result !== null) return { kind: "already-recorded", result: call.result };
        const state = (await this.reader.states(transaction, [supplierPartyId])).get(supplierPartyId);
        // 전화하지 않을 업체에 날이 잡히면 할 일에 다시 나온다. 조용히 버리지 않고 저장하지 않았다고 답한다.
        if (state?.declined === true && input.nextContactOn !== null) return { kind: "declined" };

        const at = this.clock.now();
        const write = { supplierPartyId, principalId: input.principalId, at };
        const noteId = input.memo === null ? null : await this.store.addPhoneNote(transaction, { ...write, body: input.memo });
        // 결과는 한참 뒤에도 남길 수 있다. 날을 비운 결과는 통화를 시작할 때 있던 날만 비운다 — 그 뒤에 잡은 날은 다른 운영자의 약속일 수 있다.
        const keepsLaterDate = input.nextContactOn === null && isAfter(state?.nextContactChangedAt ?? null, startedAt);
        if (!keepsLaterDate && input.nextContactOn !== (state?.nextContactOn ?? null)) {
          await this.store.changeNextContact(transaction, { ...write, nextContactOn: input.nextContactOn, noteId });
        }
        await this.store.recordResult(transaction, { callId: input.callId, result: input.result, difficulties: input.difficulties, noteId, at });

        const effects = CALL_RESULT_EFFECTS[input.result];
        if (effects.declinesFirm) await this.store.declineFirm(transaction, { supplierPartyId, principalId: input.principalId, reason: DECLINE_REASON });
        // 통화한 뒤 다른 운영자가 맡았으면 목록에서 빼는 것도 그 사람이 정한다. 거절은 누구에게 말했든 업체의 뜻이라 위에서 이미 뺐다.
        const takenOver = state?.hold != null && state.hold.principalId !== input.principalId;
        if (effects.leavesList && !takenOver) {
          await this.store.removeFromList(transaction, supplierPartyId);
          await this.store.releaseHold(transaction, supplierPartyId);
        }
        if (effects.clearsPhone === "any") await this.store.clearRefusedPhones(transaction, write);
        if (effects.clearsPhone === "dialled") await this.store.clearWrongPhone(transaction, { ...write, phoneSource, startedAt });
        return { kind: "recorded" };
      });
    });
  }

  private attempt<A>(run: () => Promise<A>): Effect.Effect<A, FirmCallFailure> {
    return Effect.tryPromise({ try: run, catch: firmCallFailure });
  }
}
