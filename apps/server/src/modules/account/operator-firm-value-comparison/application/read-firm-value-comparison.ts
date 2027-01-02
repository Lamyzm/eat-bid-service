/** @module 책임: 지금 발행의 업체 값 비교를 목록과 업체 하나로 읽는 운영자 use case를 소유한다(ADR 0162). */
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { FirmValueComparison, FirmValueComparisonList, FirmValueComparisonReader } from "../../shared/firm-value-comparison/application/firm-value-comparison-reader";

/** 저장소에 닿지 못했거나 저장된 값을 읽을 수 없다. 발행이 없다고 답하지 않는다. */
export class FirmValueComparisonUnavailable extends Error {
  constructor(cause: unknown) {
    super("Firm value comparison is unavailable", { cause });
    this.name = "FirmValueComparisonUnavailable";
  }
}

export class ReadFirmValueComparison {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: FirmValueComparisonReader,
  ) {}

  list(): Effect.Effect<FirmValueComparisonList, FirmValueComparisonUnavailable> {
    return this.read((transaction) => this.reader.list(transaction));
  }

  firm(supplierPartyId: bigint): Effect.Effect<FirmValueComparison, FirmValueComparisonUnavailable> {
    return this.read((transaction) => this.reader.firm(transaction, supplierPartyId));
  }

  private read<A>(work: (transaction: TransactionHandle) => Promise<A>): Effect.Effect<A, FirmValueComparisonUnavailable> {
    return Effect.tryPromise({
      try: () => this.snapshot.run(work),
      catch: (cause) => new FirmValueComparisonUnavailable(cause),
    });
  }
}
