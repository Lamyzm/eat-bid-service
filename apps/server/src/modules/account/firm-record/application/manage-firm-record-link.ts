/** @module 책임: 운영자가 업체의 투찰 기록 링크를 보고, 만들거나 기한을 늘리고, 끄는 use case를 소유한다(ADR 0163). */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { FirmPeriodReader } from "../../../procurement/shared/firm-period/application/firm-period-reader";
import { expiryFrom, isOpen, type RecordLink } from "../domain/record-link";
import { FirmRecordUnavailable } from "./firm-record-failures";
import type { FirmRecordLinkStore } from "./firm-record-link-store";

export interface RecordLinkState {
  readonly supplierPartyId: bigint;
  /** 지난달까지 12달에 결과가 정해진 공고가 하나라도 있는지다. */
  readonly hasRecord: boolean;
  /** 지금 열 수 있는 링크다. */
  readonly link: RecordLink | null;
}

interface Operator {
  readonly supplierPartyId: bigint;
  readonly principalId: bigint;
}

export class ManageFirmRecordLink {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly links: FirmRecordLinkStore,
    private readonly periods: FirmPeriodReader,
    private readonly clock: Clock,
    /** 추측할 수 없는 새 링크 값이다. */
    private readonly newToken: () => string,
  ) {}

  read(supplierPartyId: bigint): Effect.Effect<RecordLinkState, FirmRecordUnavailable> {
    return this.attempt((transaction) => this.stateOf(transaction, supplierPartyId, this.clock.now()));
  }

  /** 보낼 기록이 없으면 링크를 만들지 않고 null을 준다. 받은 사람이 빈 기록을 열지 않게 한다. */
  issue({ supplierPartyId, principalId }: Operator): Effect.Effect<RecordLink | null, FirmRecordUnavailable> {
    return this.attempt(async (transaction) => {
      if (!await this.hasRecord(transaction, supplierPartyId)) return null;
      const at = this.clock.now();
      return this.links.open(transaction, { supplierPartyId, principalId, at, link: { token: this.newToken(), expiresAt: expiryFrom(at) } });
    });
  }

  revoke({ supplierPartyId, principalId }: Operator): Effect.Effect<RecordLinkState, FirmRecordUnavailable> {
    return this.attempt(async (transaction) => {
      const at = this.clock.now();
      await this.links.revoke(transaction, { supplierPartyId, principalId, at });
      return this.stateOf(transaction, supplierPartyId, at);
    });
  }

  private async stateOf(transaction: TransactionHandle, supplierPartyId: bigint, now: Temporal.Instant): Promise<RecordLinkState> {
    const link = await this.links.current(transaction, supplierPartyId);
    return {
      supplierPartyId,
      hasRecord: await this.hasRecord(transaction, supplierPartyId),
      link: link !== null && isOpen(link, now) ? link : null,
    };
  }

  private async hasRecord(transaction: TransactionHandle, supplierPartyId: bigint): Promise<boolean> {
    return await this.periods.readBuild(transaction, [supplierPartyId]) !== null;
  }

  private attempt<A>(work: (transaction: TransactionHandle) => Promise<A>): Effect.Effect<A, FirmRecordUnavailable> {
    return Effect.tryPromise({ try: () => this.unitOfWork.run(work), catch: (cause) => new FirmRecordUnavailable(cause) });
  }
}
