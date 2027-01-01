/** @module 책임: 운영자가 적은 업체 목록 기준을 확인하고 이력에 한 줄 더하는 use case를 소유한다(ADR 0157 결정 4). */
import { isSeatArea, type Clock, type Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { EligibilityAreaReader } from "../../../procurement/application/eligibility-area-reader";
import type { FirmListRuleRecord } from "../../shared/listed-firms/application/listed-firm-store";
import type { FirmListRule } from "../../shared/listed-firms/domain/firm-standing";
import { ExcludedAreaNotSelectable, FirmListUnavailable } from "./firm-list-failures";

export interface AddedFirmListRule {
  readonly rule: FirmListRule;
  readonly at: Temporal.Instant;
  readonly actorPrincipalId: bigint;
}

export interface FirmListRuleWriter {
  addRule(transaction: TransactionHandle, input: AddedFirmListRule): Promise<void>;
}

export class SetFirmListRule {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly writer: FirmListRuleWriter,
    private readonly areas: Pick<EligibilityAreaReader, "listAreas">,
    private readonly clock: Clock,
  ) {}

  set(input: { readonly rule: FirmListRule; readonly actorPrincipalId: bigint }): Effect.Effect<FirmListRuleRecord, FirmListUnavailable | ExcludedAreaNotSelectable> {
    return Effect.tryPromise({
      try: async () => {
        const excluded = [...new Set(input.rule.excludedAreaCodeValueIds)];
        // 업체마다 센 지역은 자리 지역뿐이다. 자리가 아닌 코드를 받으면 아무 업체도 걸리지 않는데 뺀 것처럼 보인다.
        if (excluded.length > 0 && !await this.areSeatAreas(excluded)) throw new ExcludedAreaNotSelectable();
        const rule = { ...input.rule, excludedAreaCodeValueIds: excluded };
        const at = this.clock.now();
        await this.unitOfWork.run((transaction) => this.writer.addRule(transaction, { rule, at, actorPrincipalId: input.actorPrincipalId }));
        return { ...rule, changedAt: at };
      },
      catch: (cause) => cause instanceof ExcludedAreaNotSelectable ? cause : new FirmListUnavailable(cause),
    });
  }

  private async areSeatAreas(codeValueIds: readonly bigint[]): Promise<boolean> {
    const { groups } = await this.areas.listAreas();
    const seats = new Set(groups
      .flatMap((group) => [group.all, ...group.parts])
      .filter((area) => isSeatArea(area.code))
      .map((area) => area.codeValueId));
    return codeValueIds.every((id) => seats.has(id));
  }
}
