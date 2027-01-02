/**
 * @module 책임: 업체의 전화번호를 출처마다 읽고, 적고, 지우고, 전화에 쓸 번호를 고르는 use case를 소유한다(ADR 0160).
 *
 * 두 운영자가 같은 업체를 함께 본다. 쓰기마다 업체를 잠그고, 누른 사람이 보던 칸이 지금 칸과 다르면 쓰지 않는다. 어느 쪽이든 지금 칸을 돌려줘 화면이
 * 그것을 그린다.
 */
import type { OperatorFirmPhoneSource, OperatorFirmPhoneSourceKind } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import { chosenPhone, isSeen, phoneEntryOf, type FirmPhoneEntry } from "../../shared/firm-phones/domain/firm-phone";
import { firmPhoneFailure, FirmPhoneOwnerNotFound, FirmPhonesUnavailable, type FirmPhoneFailure } from "./firm-phone-failures";
import type { FirmPhoneStore } from "./firm-phone-store";

export interface FirmPhones {
  readonly supplierPartyId: bigint;
  readonly entries: readonly FirmPhoneEntry[];
}

type FirmPhonesEffect = Effect.Effect<FirmPhones, FirmPhoneFailure>;

interface EntryTarget {
  readonly supplierPartyId: bigint;
  readonly source: OperatorFirmPhoneSourceKind;
  /** 누른 사람이 보던 그 칸의 시각이다. 칸이 없었으면 null이다. */
  readonly seen: Temporal.Instant | null;
}

interface LockedEntry {
  readonly transaction: TransactionHandle;
  readonly entries: readonly FirmPhoneEntry[];
  readonly entry: FirmPhoneEntry | null;
  readonly seen: boolean;
  readonly at: Temporal.Instant;
}

export class ManageFirmPhones {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly store: FirmPhoneStore,
    private readonly clock: Clock,
  ) {}

  read(supplierPartyId: bigint): FirmPhonesEffect {
    return this.attempt(supplierPartyId, () => this.unitOfWork.run((transaction) => this.entriesOf(transaction, supplierPartyId)));
  }

  /** 전화번호가 하나라도 적힌 업체 번호다. */
  holders(): Effect.Effect<readonly bigint[], FirmPhonesUnavailable> {
    return Effect.tryPromise({
      try: () => this.unitOfWork.run((transaction) => this.store.holders(transaction)),
      catch: (cause) => new FirmPhonesUnavailable(cause),
    });
  }

  save(input: Omit<EntryTarget, "source"> & {
    readonly principalId: bigint;
    readonly phoneNumber: string;
    readonly source: OperatorFirmPhoneSource;
  }): FirmPhonesEffect {
    const { supplierPartyId, principalId, phoneNumber, source } = input;
    return this.change({ supplierPartyId, seen: input.seen, source: source.kind }, async ({ transaction, entries, entry, seen, at }) => {
      // 그사이 다른 운영자가 같은 번호를 적었으면 덮을 것이 없다. 확인한 날만 새로 적는다.
      const sameNumber = entry?.state === "saved" && entry.phoneNumber === phoneNumber;
      if (!seen && !sameNumber) return;
      await this.store.save(transaction, { supplierPartyId, principalId, phoneNumber, source, at });
      // 처음 찾은 번호는 따로 고르지 않아도 전화할 수 있다.
      if (chosenPhone(entries) === null) await this.store.choose(transaction, { supplierPartyId, source: source.kind, at });
    });
  }

  remove(input: EntryTarget): FirmPhonesEffect {
    return this.change(input, async ({ transaction, entry, seen, at }) => {
      if (seen && entry?.state === "saved") await this.store.remove(transaction, { ...input, at });
    });
  }

  choose(input: EntryTarget): FirmPhonesEffect {
    return this.change(input, async ({ transaction, entry, seen, at }) => {
      if (seen && entry?.state === "saved" && !entry.chosen) await this.store.choose(transaction, { ...input, at });
    });
  }

  private change(input: EntryTarget, write: (locked: LockedEntry) => Promise<void>): FirmPhonesEffect {
    return this.attempt(input.supplierPartyId, () => this.unitOfWork.run(async (transaction) => {
      await this.store.lockFirm(transaction, input.supplierPartyId);
      const entries = await this.entriesOf(transaction, input.supplierPartyId);
      const entry = phoneEntryOf(entries, input.source);
      await write({ transaction, entries, entry, seen: isSeen(entry, input.seen), at: this.clock.now() });
      return this.entriesOf(transaction, input.supplierPartyId);
    }));
  }

  private async entriesOf(transaction: TransactionHandle, supplierPartyId: bigint): Promise<readonly FirmPhoneEntry[]> {
    const entries = await this.store.entries(transaction, supplierPartyId);
    if (entries === null) throw new FirmPhoneOwnerNotFound();
    return entries;
  }

  private attempt(supplierPartyId: bigint, run: () => Promise<readonly FirmPhoneEntry[]>): FirmPhonesEffect {
    return Effect.tryPromise({ try: async () => ({ supplierPartyId, entries: await run() }), catch: firmPhoneFailure });
  }
}
