/**
 * @module 책임: 공고 상세 칸 요약(#499)이 읽는 공고의 기준(하한율·개찰 시각·참가제한지역·품목 원자)과 칸 집계 port·레코드를 정의한다.
 *
 * 칸은 (참가제한지역, 품목 원자 code value id 집합)이다. 키는 id 집합이고 저장하지 않는다 — 활성 회차 요약 build에서 매번 다시 센다.
 * 다른 업체의 이름·id는 이 port를 지나지 않는다. 화면에 낼 자리가 없어야 실수로도 나가지 않는다.
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";

/**
 * 품목 원자 집합이다. `codeValueIds`는 오름차순 정렬된 정체성이고 `atoms`는 같은 순서의 원자 글자(코드)다. 원자 글자는 표시와 wire
 * 어휘일 뿐 칸을 비교하는 키가 아니다(AGENTS 2). 품목 라벨이 없는 공고는 원천 판정 T11대로 품목 제한 없음이다.
 */
export type ItemSetRecord =
  | { readonly kind: "items"; readonly codeValueIds: readonly bigint[]; readonly atoms: readonly string[] }
  | { readonly kind: "no-item-restriction" };

/**
 * 공고 하나의 기준이다. 품목은 같은 활성 build의 요약을 먼저 읽고, 아직 요약에 없는 새 공고면 최신 개정본의 core 품목 코드를 읽는다.
 * 라벨은 있는데 원자를 하나도 못 읽었으면 `items`가 null이다(모름).
 */
export interface ItemCellAnchorRecord {
  readonly floorRate: BidRate | null;
  /** 최신 개정본의 구매기관(`purchaser`)이다. 관측되지 않았으면 null이고 학교 층을 세지 않는다. */
  readonly organizationId: bigint | null;
  /** 개찰(예정) 시각이다. 모르면 null이고 기준 달은 요청 시각의 달이 된다. */
  readonly openedAt: Temporal.Instant | null;
  /** 최신 개정본의 참가제한지역이다. 코드 순서이며 비어 있으면 관측되지 않은 것이다. */
  readonly areas: readonly EligibilityAreaRecord[];
  readonly items: ItemSetRecord | null;
}

/** 개찰 시각 `[from, before)`, 하한율, 참가제한지역 하나다. */
export interface ItemCellWindow {
  readonly from: Temporal.Instant;
  readonly before: Temporal.Instant;
  readonly floorRate: BidRate;
  readonly areaCodeValueId: bigint;
}

/**
 * 구매기관 하나의 개찰 시각 `[from, before)`와, 이 공고보다 먼저 개찰한 공고를 세는 끝(`earlierThan`, 이 공고의 개찰 시각)이다. 학교 층은
 * 지역·하한율·품목으로 거르지 않는다 — 그 학교가 낸 공고 전부다.
 */
export interface OrganizationWindow {
  readonly organizationId: bigint;
  readonly from: Temporal.Instant;
  readonly before: Temporal.Instant;
  readonly earlierThan: Temporal.Instant;
}

/**
 * 공고 묶음 하나의 공고 수와 기초금액·참여 가운데 값이다. 보간 없는 실제 관측값(`percentile_disc`)이고, 공고가 없으면 가운데 값은 null이다.
 * 낙찰 값 분포는 세지 않는다 — 품목이 바꾸지 못하는 값이라 이 판의 재료가 아니다(#499 판정 (다)). 표본이 적을 때 가운데 값을 숨기는
 * 판단은 use case가 한다 — 어댑터는 센 그대로 돌려준다.
 */
export interface ItemCellCountsRecord {
  readonly roundCount: number;
  readonly medianBaseAmount: Money | null;
  readonly medianBidderCount: number | null;
}

/**
 * 학교 층 집계다. `priorRoundCount`는 수집한 전 기간에서 이 공고보다 먼저 개찰한 그 학교 공고 수다 — 12달 창이 비어도 그 전에 공고가
 * 있었으면 "첫 공고"가 아니다. 창 밖 기록을 보지 않고 첫 공고라고 단정하지 않는다(AGENTS 3).
 */
export interface OrganizationCountsRecord extends ItemCellCountsRecord {
  readonly priorRoundCount: number;
}

export interface ItemCellRecord extends ItemCellCountsRecord {
  readonly items: ItemSetRecord;
}

export interface ItemCellTallyRecord {
  readonly cells: readonly ItemCellRecord[];
  /** 품목 원자를 못 읽은 공고까지 든 지역 전체다. */
  readonly total: ItemCellCountsRecord;
  /** 라벨은 있는데 원자를 하나도 못 읽은(어휘 밖 낱말) 공고 수다. 어느 칸에도 넣지 않는다. */
  readonly unknownItemRoundCount: number;
}

export interface ItemCellReader {
  /** 공고가 없으면 null이다. */
  findAnchor(auctionAttemptId: bigint): Promise<ItemCellAnchorRecord | null>;
  tally(window: ItemCellWindow): Promise<ItemCellTallyRecord>;
  tallyOrganization(window: OrganizationWindow): Promise<OrganizationCountsRecord>;
  activeLineage(): Promise<MartBuildLineage | null>;
}
