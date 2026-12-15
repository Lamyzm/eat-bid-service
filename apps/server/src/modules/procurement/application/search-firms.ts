/**
 * @module 책임: 업체 찾기(`searchFirms`) use case — 이용권 판정 뒤 계정의 KST 하루 검색 횟수를 원자적으로 쓰고 이름 검색 한 쪽을 읽는다 — 를
 * 소유한다(#936, ADR 0099 결정 6).
 */
import type { Clock, Temporal } from "@eatbid/domain";
import type { Effect } from "effect";

import { KST_TIME_ZONE } from "../domain/kst-month";
import { firmWindowOf } from "./firm-detail";
import type { FirmDetailReader, FirmSearchRowRecord, FirmSearchUsageStore } from "./firm-detail-reader";
import {
  attemptFirm,
  FirmQueryInvalid,
  FirmSearchQuotaExceeded,
  type FirmFailure,
  type FirmPassCheck,
  type Gated,
} from "./firm-failures";
import type { MartBuildLineage } from "./mart-build-lineage";

/** 조회 시각의 KST 날짜다. 검색 한도가 다시 열리는 경계다. */
export function kstDayOf(instant: Temporal.Instant): string {
  return instant.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate().toString();
}

export interface FirmSearchRecord {
  readonly asOf: Temporal.Instant;
  readonly rows: readonly FirmSearchRowRecord[];
  readonly sameNameCount: number;
  readonly totalCount: number;
  readonly nextCursor: bigint | null;
  readonly quota: { readonly day: string; readonly used: number; readonly limit: number };
  readonly lineage: MartBuildLineage | null;
}

export class SearchFirms {
  constructor(
    private readonly reader: FirmDetailReader,
    private readonly usage: FirmSearchUsageStore,
    private readonly pass: FirmPassCheck,
    private readonly clock: Clock,
    private readonly searchDailyLimit: number,
  ) {}

  /**
   * 이름 검색이다. 새 검색(첫 쪽)만 하루 횟수를 하나 쓴다 — 다음 쪽까지 세면 같은 검색을 넘겨 보는 것이 한도를 깎는다. 이용권 판정이 먼저라
   * 이용권 없는 계정의 요청은 횟수를 쓰지 않는다.
   */
  execute(input: {
    readonly workspaceId: bigint;
    readonly principalId: bigint;
    readonly text: string;
    readonly afterSupplierPartyId: bigint | null;
    readonly limit: number;
  }): Effect.Effect<Gated<FirmSearchRecord>, FirmFailure> {
    return attemptFirm(async () => {
      if (!await this.pass.holdsPass(input.workspaceId)) return { kind: "no-pass" };
      const asOf = this.clock.now();
      const day = kstDayOf(asOf);
      const used = input.afterSupplierPartyId === null
        ? await this.usage.consume({ principalId: input.principalId, dayKst: day, limit: this.searchDailyLimit })
        : await this.usage.read({ principalId: input.principalId, dayKst: day });
      if (used === null) throw new FirmSearchQuotaExceeded(day, this.searchDailyLimit);
      const lineage = await this.reader.readLineage();
      const read = await this.reader.search({
        text: input.text,
        afterSupplierPartyId: input.afterSupplierPartyId,
        limit: input.limit + 1,
        buildId: lineage?.buildId ?? null,
        recentRange: firmWindowOf("12m", asOf).range,
        labelSince: firmWindowOf("24m", asOf).range.openedFrom,
      });
      if (read.kind === "cursor-missing") throw new FirmQueryInvalid("cursor-missing");
      const rows = read.rows.slice(0, input.limit);
      const nextCursor = read.rows.length > input.limit ? rows.at(-1)?.supplierPartyId ?? null : null;
      return {
        kind: "ready",
        value: {
          asOf,
          rows,
          sameNameCount: read.sameNameCount,
          totalCount: read.totalCount,
          nextCursor,
          quota: { day, used, limit: this.searchDailyLimit },
          lineage,
        },
      };
    });
  }
}
