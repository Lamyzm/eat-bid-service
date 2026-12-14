/**
 * @module 책임: 넣을 공고 조건 판의 숫자(축마다 그 축만 뺀 나머지 조건으로 센 공고 수)를 계정 사업장 지역 안에서 세는 use case를 소유한다.
 *
 * 축마다 지역 집합을 여기서 닫고 reader는 세기만 한다. 집합을 닫는 규칙은 목록과 같은 `resolveBidBoardScope`라 조건 판의 `total`과 목록 줄 수가
 * 같은 공고를 말한다.
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import { AUCTION_ITEM_ATOMS } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { BidBoardFacetReader } from "./bid-board-facet-reader";
import {
  areaIdsOf,
  BidBoardBusinessNotOwned,
  resolveBidBoardScope,
  type BidBoardConditions,
  type BidBoardDue,
} from "./bid-board-scope";
import type { BusinessAreaReader } from "./business-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { businessAreaWindowOf } from "./get-my-bid-board";
import { BOARD_FLOOR_RATES, dueClosesBefore } from "./open-board-listing";

const DUES: readonly BidBoardDue[] = ["today", "3d", "7d", "30d"];

export interface MyBidBoardFacetsRecord {
  readonly asOf: Temporal.Instant;
  readonly openAuctionBuildId: bigint | null;
  readonly total: number;
  /** 계정의 활성 등록 사업장 전부(등록 순)다. 지역이 없는 사업장도 0건으로 있다. */
  readonly byBusiness: readonly { readonly businessId: bigint; readonly count: number }[];
  /** 계정 사업장 지역 전부다. */
  readonly byArea: readonly { readonly eligibilityAreaId: bigint; readonly count: number }[];
  /** 품목 원자 여덟 모두(화면 순)다. */
  readonly byItem: readonly { readonly item: AuctionItemAtom; readonly count: number }[];
  readonly byDue: readonly { readonly due: BidBoardDue; readonly count: number }[];
}

export class GetMyBidBoardFacets {
  constructor(
    private readonly reader: BidBoardFacetReader,
    private readonly businessAreas: BusinessAreaReader,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly principal: ResolvedPrincipal; readonly conditions: BidBoardConditions }): Effect.Effect<
    MyBidBoardFacetsRecord,
    ProcurementDependencyUnavailable | BidBoardBusinessNotOwned
  > {
    return Effect.tryPromise({
      try: () => this.read(input.principal, input.conditions),
      catch: (cause) => cause instanceof BidBoardBusinessNotOwned ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(principal: ResolvedPrincipal, conditions: BidBoardConditions): Promise<MyBidBoardFacetsRecord> {
    // 요청당 한 번 읽는다. 사업장 지역 창·마감 칩 창·열림 판정이 같은 기준 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const all = await this.businessAreas.read(principal.workspace.workspaceId, businessAreaWindowOf(asOf));
    const scope = resolveBidBoardScope(all, conditions);
    const selectedBusinessAreas = areaIdsOf(scope.businesses);
    const counts = await this.reader.count({
      asOf,
      scopeAreaIds: areaIdsOf(all),
      selectedAreaIds: scope.codeValueIds,
      // 사업장 축은 사업장 조건만 뺀다. 고른 참가제한지역은 그대로 건다.
      businessAreaIds: all.map((business) => ({
        businessId: business.registeredBusinessId,
        areaIds: business.areas.map((area) => area.codeValueId).filter((id) => scope.areaIds.includes(id)),
      })),
      // 지역 축은 지역 조건만 뺀다. 고른 사업장의 지역만 칸이 걸릴 수 있다.
      areaCandidates: selectedBusinessAreas,
      itemAtoms: conditions.itemAtoms,
      includeUnknownItem: conditions.includeUnknownItem,
      searchText: conditions.searchText,
      closesBefore: dueClosesBefore(asOf, conditions.due ?? "30d"),
      dues: DUES.map((due) => ({ due, closesBefore: dueClosesBefore(asOf, due) })),
      floorRates: BOARD_FLOOR_RATES,
    });
    return {
      asOf,
      openAuctionBuildId: counts.openAuctionBuildId,
      total: counts.total,
      byBusiness: all.map((business) => ({
        businessId: business.registeredBusinessId,
        count: counts.byBusiness.get(business.registeredBusinessId) ?? 0,
      })),
      byArea: areaIdsOf(all).map((eligibilityAreaId) => ({ eligibilityAreaId, count: counts.byArea.get(eligibilityAreaId) ?? 0 })),
      byItem: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: counts.byItem.get(item) ?? 0 })),
      byDue: DUES.map((due) => ({ due, count: counts.byDue.get(due) ?? 0 })),
    };
  }
}
