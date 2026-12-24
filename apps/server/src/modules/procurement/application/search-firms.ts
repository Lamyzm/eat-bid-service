/**
 * @module 책임: 업체 찾기(`searchFirms`) use case — 이용권 판정 뒤 계정의 KST 하루 검색 횟수를 원자적으로 쓰고 이름 검색 한 쪽을 읽는다 — 와
 * 머리 찾기 판의 업체 묶음(앞 몇 줄과 전체 수, 횟수를 쓰지 않음)을 소유한다(#936·#1005, ADR 0099 결정 6). 부르는 쪽이 원하면 한 쪽 줄의
 * 주로 낸 지역을 업체 상세와 같은 판정으로 함께 읽는다(#1110).
 */
import type { Clock, Temporal } from "@eatbid/domain";
import type { Effect } from "effect";

import { KST_TIME_ZONE } from "../domain/kst-month";
import { firmWindowOf, MAIN_AREA_MINIMUM_AUCTIONS, MAIN_AREA_MINIMUM_SHARE } from "./firm-detail";
import type { CodeReferenceRecord } from "./auction-reader";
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
import type { FirmRoundBasis } from "../shared/firm-round/application/firm-round-source";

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
  readonly basis: FirmRoundBasis | null;
  /**
   * 줄마다 주로 낸 지역과 그것을 정한 참가제한지역 회차 mart 계보다. 요청이 원하지 않았으면 null이다. 정하지 못한 업체는 지도에 없다.
   */
  readonly mainAreas: {
    readonly byFirm: ReadonlyMap<bigint, CodeReferenceRecord>;
    readonly lineage: MartBuildLineage | null;
  } | null;
}

/** 머리 찾기 판의 업체 묶음이다. 업체 찾기 첫 쪽의 앞 줄과 같은 순서다. */
export interface FirmSearchPreviewRecord {
  readonly rows: readonly FirmSearchRowRecord[];
  readonly totalCount: number;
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
    readonly includeMainArea: boolean;
  }): Effect.Effect<Gated<FirmSearchRecord>, FirmFailure> {
    return attemptFirm(async () => {
      if (!await this.pass.holdsPass(input.workspaceId)) return { kind: "no-pass" };
      const asOf = this.clock.now();
      const day = kstDayOf(asOf);
      const used = input.afterSupplierPartyId === null
        ? await this.usage.consume({ principalId: input.principalId, dayKst: day, limit: this.searchDailyLimit })
        : await this.usage.read({ principalId: input.principalId, dayKst: day });
      if (used === null) throw new FirmSearchQuotaExceeded(day, this.searchDailyLimit);
      const basis = await this.reader.readRoundBasis();
      const read = await this.reader.search({
        text: input.text,
        afterSupplierPartyId: input.afterSupplierPartyId,
        limit: input.limit + 1,
        rounds: basis?.source ?? null,
        recentRange: firmWindowOf("12m", asOf).range,
        labelSince: firmWindowOf("24m", asOf).range.openedFrom,
      });
      if (read.kind === "cursor-missing") throw new FirmQueryInvalid("cursor-missing");
      const rows = read.rows.slice(0, input.limit);
      const nextCursor = read.rows.length > input.limit ? rows.at(-1)?.supplierPartyId ?? null : null;
      const mainAreas = input.includeMainArea ? await this.readMainAreas(rows, basis, asOf) : null;
      return {
        kind: "ready",
        value: {
          asOf,
          rows,
          sameNameCount: read.sameNameCount,
          totalCount: read.totalCount,
          nextCursor,
          quota: { day, used, limit: this.searchDailyLimit },
          basis,
          mainAreas,
        },
      };
    });
  }

  /** 한 쪽 줄의 주로 낸 지역이다. 창은 줄의 `recent`와 같은 지난 12달이다. 두 mart 가운데 하나라도 활성 build가 없으면 아무 업체도 정하지 않는다. */
  private async readMainAreas(
    rows: readonly FirmSearchRowRecord[],
    basis: FirmRoundBasis | null,
    asOf: Temporal.Instant,
  ): Promise<NonNullable<FirmSearchRecord["mainAreas"]>> {
    const areaLineage = await this.reader.readMainAreaLineage();
    if (basis === null || areaLineage === null || rows.length === 0) return { byFirm: new Map(), lineage: areaLineage };
    const byFirm = await this.reader.readMainAreas({
      firmBuildId: basis.lineage.buildId,
      areaBuildId: areaLineage.buildId,
      supplierPartyIds: rows.map((row) => row.supplierPartyId),
      range: firmWindowOf("12m", asOf).range,
      minimumAuctions: MAIN_AREA_MINIMUM_AUCTIONS,
      minimumShare: MAIN_AREA_MINIMUM_SHARE,
    });
    return { byFirm, lineage: areaLineage };
  }

  /**
   * 머리 찾기 판의 업체 묶음이다(#1005). 판은 글자를 칠 때마다 묻기 때문에 하루 검색 횟수를 쓰지 않는다 — 세면 업체 이름 하나를 치는 동안
   * 한도가 바닥난다. 대신 `limit`(다섯 줄)만 낸다. 전체 목록을 넘겨 보는 길은 횟수를 세는 `execute`뿐이라 결과 수 한도와 횟수 한도가 함께
   * 이름 긁기를 막는다. 이용권 판정은 같다.
   */
  preview(input: {
    readonly workspaceId: bigint;
    readonly text: string;
    readonly limit: number;
  }): Effect.Effect<Gated<FirmSearchPreviewRecord>, FirmFailure> {
    return attemptFirm(async () => {
      if (!await this.pass.holdsPass(input.workspaceId)) return { kind: "no-pass" };
      const asOf = this.clock.now();
      const basis = await this.reader.readRoundBasis();
      const read = await this.reader.search({
        text: input.text,
        afterSupplierPartyId: null,
        limit: input.limit,
        rounds: basis?.source ?? null,
        recentRange: firmWindowOf("12m", asOf).range,
        labelSince: firmWindowOf("24m", asOf).range.openedFrom,
      });
      // 커서 없이 읽었으므로 cursor-missing은 reader 결함이다. 빈 묶음으로 숨기지 않고 의존성 실패로 닫는다(AGENTS 3).
      if (read.kind === "cursor-missing") throw new Error("커서 없는 업체 검색이 cursor-missing을 냈다");
      return { kind: "ready", value: { rows: read.rows.slice(0, input.limit), totalCount: read.totalCount } };
    });
  }
}
