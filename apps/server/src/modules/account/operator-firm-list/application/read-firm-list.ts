/** @module 책임: 전국 업체의 목록 한 벌을 우리 고객 판정과 같은 시각에 읽는 use case를 소유한다(ADR 0157). */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { OperatorSharedCustomers } from "../../application/operator-shared-customers";
import type { ListedFirms, ListedFirmsView } from "../../shared/listed-firms/application/listed-firms";
import { FirmListUnavailable } from "./firm-list-failures";

export interface FirmListView extends ListedFirmsView {
  readonly asOf: Temporal.Instant;
}

export class ReadFirmList {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly firms: ListedFirms,
    private readonly customers: Pick<OperatorSharedCustomers, "counted">,
    private readonly clock: Clock,
  ) {}

  read(): Effect.Effect<FirmListView, FirmListUnavailable> {
    return Effect.tryPromise({
      try: async () => {
        const asOf = this.clock.now();
        // 우리 고객은 업체 화면과 할 일이 쓰는 것과 같은 집합이다. 여기서 따로 정하면 두 화면이 다른 업체를 고객이라고 한다.
        const customerWorkspaceIds = [...(await this.customers.counted(asOf)).keys()];
        return { ...await this.snapshot.run((transaction) => this.firms.read(transaction, { customerWorkspaceIds })), asOf };
      },
      catch: (cause) => new FirmListUnavailable(cause),
    });
  }
}
