/** @module 책임: 연락할 업체를 담고 빼고 차례를 바꾸고 맡는 use case를 소유한다(ADR 0158). */
import type { Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import { liveCallAt } from "../domain/call-rules";
import { FirmCallTargetNotFound, firmCallFailure, type FirmCallFailure } from "./firm-call-failures";
import type { FirmCallReader, FirmCallState } from "./firm-call-reader";
import type { FirmCallStore } from "./firm-call-store";
import type { SeatCustomer, SeatCustomers } from "./seat-customers";

interface FirmCommand {
  readonly supplierPartyId: bigint;
  readonly principalId: bigint;
}

type OnCall = { readonly kind: "on-call"; readonly principalId: bigint };
type Declined = { readonly kind: "declined" };
type SeatTaken = { readonly kind: "seat-taken"; readonly customers: readonly SeatCustomer[] };

export type AddOutcome = { readonly kind: "added" } | SeatTaken | Declined | { readonly kind: "full" };
export type RemoveOutcome = { readonly kind: "removed" } | OnCall;
export type OrderOutcome = { readonly kind: "saved" } | { readonly kind: "list-changed" };
export type HoldOutcome = { readonly kind: "held" } | OnCall | Declined;

export class EditCallList {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly reader: FirmCallReader,
    private readonly store: FirmCallStore,
    private readonly seats: SeatCustomers,
    private readonly clock: Clock,
    private readonly limit: number,
  ) {}

  add(input: FirmCommand & { readonly seatConfirmed: boolean }): Effect.Effect<AddOutcome, FirmCallFailure> {
    return this.attempt(async () => {
      const customers = input.seatConfirmed ? [] : await this.seats.beforeAdding(input.supplierPartyId);
      if (customers.length > 0) return { kind: "seat-taken", customers };
      return this.unitOfWork.run(async (transaction): Promise<AddOutcome> => {
        const state = await this.lockedState(transaction, input.supplierPartyId);
        if (state === undefined) throw new FirmCallTargetNotFound();
        if (state.declined) return { kind: "declined" };
        if (state.inList) return { kind: "added" };
        await this.store.lockList(transaction);
        if ((await this.reader.listEntries(transaction)).length >= this.limit) return { kind: "full" };
        await this.store.addToList(transaction, { ...input, at: this.clock.now() });
        return { kind: "added" };
      });
    });
  }

  remove(input: FirmCommand): Effect.Effect<RemoveOutcome, FirmCallFailure> {
    return this.attempt(() => this.unitOfWork.run(async (transaction): Promise<RemoveOutcome> => {
      const other = this.otherOnCall(await this.lockedState(transaction, input.supplierPartyId), input.principalId);
      if (other !== null) return other;
      await this.store.removeFromList(transaction, input.supplierPartyId);
      await this.store.releaseHold(transaction, input.supplierPartyId);
      return { kind: "removed" };
    }));
  }

  /** 다른 사람이 맡은 업체면 넘겨받는다. 통화 중인 업체만 넘겨받지 못한다. */
  hold(input: FirmCommand): Effect.Effect<HoldOutcome, FirmCallFailure> {
    return this.attempt(() => this.unitOfWork.run(async (transaction): Promise<HoldOutcome> => {
      const state = await this.lockedState(transaction, input.supplierPartyId);
      if (state === undefined) throw new FirmCallTargetNotFound();
      if (state.declined) return { kind: "declined" };
      const other = this.otherOnCall(state, input.principalId);
      if (other !== null) return other;
      await this.store.hold(transaction, { ...input, at: this.clock.now() });
      return { kind: "held" };
    }));
  }

  order(supplierPartyIds: readonly bigint[]): Effect.Effect<OrderOutcome, FirmCallFailure> {
    return this.attempt(() => this.unitOfWork.run(async (transaction): Promise<OrderOutcome> => {
      await this.store.lockList(transaction);
      const current = new Set((await this.reader.listEntries(transaction)).map((entry) => entry.supplierPartyId));
      const sent = new Set(supplierPartyIds);
      // 그사이 담긴 업체의 자리를 지어내거나 빠진 업체를 되살리지 않는다.
      if (sent.size !== supplierPartyIds.length || sent.size !== current.size || supplierPartyIds.some((id) => !current.has(id))) {
        return { kind: "list-changed" };
      }
      await this.store.saveOrder(transaction, supplierPartyIds);
      return { kind: "saved" };
    }));
  }

  private async lockedState(transaction: TransactionHandle, supplierPartyId: bigint): Promise<FirmCallState | undefined> {
    await this.store.lockFirm(transaction, supplierPartyId);
    return (await this.reader.states(transaction, [supplierPartyId])).get(supplierPartyId);
  }

  private otherOnCall(state: FirmCallState | undefined, principalId: bigint): OnCall | null {
    const call = liveCallAt(state?.openCall ?? null, this.clock.now());
    return call === null || call.principalId === principalId ? null : { kind: "on-call", principalId: call.principalId };
  }

  private attempt<A>(run: () => Promise<A>): Effect.Effect<A, FirmCallFailure> {
    return Effect.tryPromise({ try: run, catch: firmCallFailure });
  }
}
