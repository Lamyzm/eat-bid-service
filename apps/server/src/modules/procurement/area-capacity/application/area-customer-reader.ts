/** @module 책임: 지역별 고객 사업장을 세는 use case가 읽는 사실 — 사업장마다 지난 투찰에서 가장 많이 넣은 지역과 고른 지역 — 의 port와 record를 정의한다(#1435). */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";

/** 자리를 세는 지역만 온다(ADR 0146 결정 7). 시군구로 나누는 시도의 `전체` 코드는 빠지고, 시도 하나를 한 자리로 세는 시도의 시군구 코드는 그 시도로 온다. */
export interface AreaBusinessRecord {
  readonly registeredBusinessId: bigint;
  readonly workspaceId: bigint;
  readonly businessNumber: string;
  /** 업체가 하나로 이어졌을 때만 있다. */
  readonly label: string | null;
  /** 창 안에 넣은 공고 수다. 자리로 세지 않는 시도 전체 제한 공고도 든다. 번호를 업체 하나로 잇지 못했거나 활성 build가 없으면 null이다. */
  readonly noticeCount: number | null;
  /** 가장 많이 넣은 지역이다. 같은 수로 가장 많은 지역이 여럿이면 모두 온다. 코드 순이다. */
  readonly topBidAreas: readonly { readonly area: EligibilityAreaRecord; readonly noticeCount: number }[];
  readonly chosenAreas: readonly EligibilityAreaRecord[];
}

export interface AreaBusinessesRecord {
  /** 고객 번호 순, 같은 고객이면 등록 순이다. */
  readonly businesses: readonly AreaBusinessRecord[];
  readonly firmRoundLineage: MartBuildLineage | null;
  readonly eligibilityRoundLineage: MartBuildLineage | null;
}

export interface AreaCustomerReader {
  /** 물은 계정들의 살아 있는 사업장 전부다. 지난 투찰은 `[openedFrom, openedBefore)`에 개찰한 공고에서 센다. */
  read(snapshot: TransactionHandle, input: {
    readonly workspaceIds: readonly bigint[];
    readonly openedFrom: Temporal.Instant;
    readonly openedBefore: Temporal.Instant;
  }): Promise<AreaBusinessesRecord>;
}
