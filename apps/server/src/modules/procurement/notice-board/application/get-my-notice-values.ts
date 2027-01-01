/**
 * @module 책임: 넣을 공고 보이는 쪽 값 — 요청 계정의 고른 사업장들이 보이는 쪽 공고(최대 100건)마다 받을 사업장 값 칸·전국 규칙 값·표 한 칸 값을
 * 이용권을 먼저 보는 문과 확장과 같은 값 고르기로 정하고, 낸 값을 화면 장부에 남기는 use case를 소유한다(PDR-0038 결정 4, #1246). 값이 있는지만
 * 묻는 홈도 같은 판정을 쓰고 장부에는 남기지 않는다(#1546).
 *
 * 보이는 쪽만 계산한다 — 마감 전 공고 전부의 값을 미리 계산하지 않는다(#1246 값 칸 범위). 목록(공개 사실)과 값(계정 응답)을 나눈 까닭은 ADR 0129
 * 결정 1이다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { CheckAuctionAmountAccess } from "../../../entitlement/application/auction-amount-access";
import { kstMonthOf } from "../../domain/kst-month";
import type { BidBoardItemHistoryReader } from "../../application/bid-board-item-history-reader";
import type { BidDisplayLedger } from "../../application/bid-display-ledger";
import type { DecideLearnedPick } from "../../application/decide-learned-pick";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { MyLedgerBusiness } from "../../application/my-auction-ledger";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { OpenAuctionReader } from "../../application/open-auction-reader";
import { openAuctionsById } from "../../shared/open-auction/application/open-auctions-by-id";
import type { AccountValueGate } from "../../shared/value-split/application/account-value-gate";
import {
  ComputeNoticeValueRows,
  noticeValueAuctionOfOpen,
  type NoticeValueRowRecord,
} from "../../shared/notice-value/application/notice-value-rows";

export type { NoticeValueRowRecord } from "../../shared/notice-value/application/notice-value-rows";

/**
 * 보이는 쪽 값의 판이다. 문(이용권 먼저)·표 한 칸 규칙을 바꾸면 올린다. 값 고르기 자체의 판은 장부 줄(방법·판)이, 사업장끼리 값을 나눈
 * 규칙의 판은 배정 줄(`rule_version`)이 따로 남긴다(AGENTS 7).
 */
export const NOTICE_VALUES_CALCULATION_VERSION = "notice-values-3";

export interface MyNoticeValuesRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly rows: readonly NoticeValueRowRecord[];
  /** 고른 사업장이다. 원본 업체로 이어졌는지(`linked`)는 presenter가 최근 넣은 지역과 같은 규칙으로 옮긴다. */
  readonly businesses: readonly MyLedgerBusiness[];
  readonly snapshotLineage: MartBuildLineage | null;
}

export interface GetMyNoticeValuesInput {
  readonly principal: ResolvedPrincipal;
  readonly auctionAttemptIds: readonly bigint[];
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  readonly includeValueModels: boolean;
  /**
   * 응답이 싣는 것이다. `states`는 값이 있는지만 싣는다. 장부는 보인 값의 기록이라, 싣지 않은 값을 남기면 복기가 보이지 않은 값을 견준다(ADR 0068).
   */
  readonly shown: "values" | "states";
}

export class GetMyNoticeValues {
  private readonly rows: ComputeNoticeValueRows;

  constructor(
    private readonly auctions: OpenAuctionReader,
    decideLearnedPick: DecideLearnedPick,
    amountAccess: Pick<CheckAuctionAmountAccess, "forWorkspace">,
    itemHistory: BidBoardItemHistoryReader,
    private readonly ledger: BidDisplayLedger,
    private readonly clock: Clock,
    accountValues: AccountValueGate,
  ) {
    this.rows = new ComputeNoticeValueRows(decideLearnedPick, amountAccess, itemHistory, accountValues);
  }

  execute(input: GetMyNoticeValuesInput): Effect.Effect<MyNoticeValuesRecord, ProcurementDependencyUnavailable | RegisteredBusinessForbidden> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetMyNoticeValuesInput): Promise<MyNoticeValuesRecord> {
    // 요청당 한 번 읽는다. 열림 판정·맞춤 달·장부 시각이 같은 기준 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const workspaceId = input.principal.workspace.workspaceId;
    const ids = [...new Set(input.auctionAttemptIds)];
    const page = await openAuctionsById(this.auctions, asOf, ids);
    const computed = await this.rows.compute({
      workspaceId,
      month: kstMonthOf(asOf),
      asOf,
      auctions: page.auctions.map(noticeValueAuctionOfOpen),
      businessIds: input.businessIds,
      includeValueModels: input.includeValueModels,
      shownNational: true,
      purpose: { kind: "list" },
    });
    // 응답에 실은 금액은 모두 장부에 남긴다(ADR 0068). 장부는 던지지 않는다.
    if (input.shown === "values") await this.ledger.record({ workspaceId, servedAt: asOf, entries: computed.ledgerEntries });
    return {
      asOf,
      calculationVersion: NOTICE_VALUES_CALCULATION_VERSION,
      rows: computed.rows,
      businesses: computed.businesses,
      snapshotLineage: page.snapshotLineage,
    };
  }
}
