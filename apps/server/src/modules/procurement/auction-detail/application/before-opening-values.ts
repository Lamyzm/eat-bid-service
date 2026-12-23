/**
 * @module 책임: 공고 상세 개찰 전(개찰 전·명단 대기) 칸에서 사업장마다 넣은 금액과 eatbid 값 한 칸을 정한다 — 마감 전에는 넣을 공고와 같은 값을
 * 지금 고르고, 마감 뒤에는 다시 고르지 않고 화면 장부에 마감 전 보인 마지막 값을, 그것도 없으면 마감 시각 기준으로 고른 값을 낸다(#1245 D2).
 *
 * 마감 뒤에 지금 다시 고르면 이용권·달·참여 수가 바뀐 값이 나와 "그때 받은 값"이 아니게 된다. 그래서 마감 뒤 값은 장부가 권위이고, 장부에 없을 때만
 * 마감 시각의 재료(그 달·마감 전 마지막 참여 수)로 고른다. 마감 뒤 경로는 장부에 쓰지 않는다 — 그때 보인 값이 아니다.
 */
import { Temporal, type BaseRelativeBidRate, type Money } from "@eatbid/domain";

import type { AuctionRecord } from "../../application/auction-reader";
import { ledgerAmount, submittedValueOf, type LedgerValue } from "../../application/auction-ledger-row";
import type { BidBoardNationalReason } from "../../application/bid-board-cells";
import type { BidDisplayLedger } from "../../application/bid-display-ledger";
import type { BusinessValueRecord } from "../../application/decide-business-value";
import type { MyLedgerBusiness } from "../../application/my-auction-ledger";
import type { OpenAuctionReader } from "../../application/open-auction-reader";
import { kstMonthOf } from "../../domain/kst-month";
import type { NoticeValueCellRecord } from "../../shared/notice-value/application/notice-value-cells";
import {
  noticeValueAuctionOfOpen,
  type ComputeNoticeValueRows,
  type NoticeValueAuction,
} from "../../shared/notice-value/application/notice-value-rows";
import { openAuctionsById } from "../../shared/open-auction/application/open-auctions-by-id";
import type { BeforeOpeningFactReader, ServedValueMethod, ServedValueRecord } from "./before-opening-fact-reader";

/** 개찰 전 칸 규칙의 판이다. 세 갈래(지금·장부·마감 시각)의 순서나 방식 id 대응을 바꾸면 올린다(AGENTS 7). */
export const BEFORE_OPENING_CALCULATION_VERSION = "before-opening-1";

/** 화면이 그 값에 붙일 방식이다. 학습(K2)·구간(V6)·업체 맞춤(B0)·전국 규칙이다. */
export type BeforeOpeningModelId = "k2" | "v6" | "b0" | "national";

/** 값이 어디서 왔는가다: 지금 고름, 장부의 마감 전 마지막 값, 장부에 없어 마감 시각 기준으로 고름. */
export type BeforeOpeningBasis = "live" | "served-before-close" | "at-close";

export type BeforeOpeningEatbidRecord =
  | {
    readonly kind: "value";
    readonly modelId: BeforeOpeningModelId;
    readonly position: { readonly amount: Money; readonly baseRelativeRate: BaseRelativeBidRate };
    /** 전국 규칙 값이면 물러선 까닭이다. 장부에서 되살린 값은 까닭을 모르므로 null이다. */
    readonly nationalReason: BidBoardNationalReason | null;
    readonly basis: BeforeOpeningBasis;
  }
  | { readonly kind: "floor-rate-excluded" | "no-pass" | "not-computed" | "not-offered" };

export interface BeforeOpeningRowRecord {
  readonly registeredBusinessId: bigint;
  /** 확장이 본 마지막 넣은 금액이다(기초금액 대비 %와 원). 본 적 없으면 null이다. */
  readonly bid: LedgerValue | null;
  readonly eatbid: BeforeOpeningEatbidRecord;
}

const METHOD_MODEL: Readonly<Record<ServedValueMethod, BeforeOpeningModelId>> = {
  learned: "k2",
  "segment-pick": "v6",
  "market-pick": "b0",
  "national-rule": "national",
};

const NOT_COMPUTED: BeforeOpeningEatbidRecord = { kind: "not-computed" };

export class DecideBeforeOpeningValues {
  constructor(
    private readonly openAuctions: OpenAuctionReader,
    private readonly rows: Pick<ComputeNoticeValueRows, "compute">,
    private readonly facts: BeforeOpeningFactReader,
    private readonly ledger: BidDisplayLedger,
  ) {}

  /** 사업장마다 한 줄(받은 순서 그대로)이다. 사업장이 없으면 빈 배열이다. */
  async rowsFor(input: {
    readonly workspaceId: bigint;
    readonly auction: AuctionRecord;
    readonly asOf: Temporal.Instant;
    readonly businesses: readonly MyLedgerBusiness[];
  }): Promise<readonly BeforeOpeningRowRecord[]> {
    const { auction, businesses } = input;
    if (businesses.length === 0) return [];
    const auctionAttemptId = BigInt(auction.auctionId);
    const submitted = await this.facts.submittedAmounts({
      registeredBusinessIds: businesses.map((business) => business.registeredBusinessId),
      auctionAttemptId,
    });
    const eatbid = await this.eatbidOf(input, auctionAttemptId);
    return businesses.map((business) => {
      const amount = submitted.get(business.registeredBusinessId);
      return {
        registeredBusinessId: business.registeredBusinessId,
        bid: amount === undefined ? null : submittedValueOf(amount, auction.baseAmount),
        eatbid: eatbid.get(business.registeredBusinessId) ?? NOT_COMPUTED,
      };
    });
  }

  private async eatbidOf(
    input: Parameters<DecideBeforeOpeningValues["rowsFor"]>[0],
    auctionAttemptId: bigint,
  ): Promise<ReadonlyMap<bigint, BeforeOpeningEatbidRecord>> {
    const { auction, asOf, businesses, workspaceId } = input;
    const closesAt = auction.deadlineAt;
    const beforeClose = closesAt === null || Temporal.Instant.compare(asOf, closesAt) < 0;
    if (beforeClose) {
      // 마감 전: 넣을 공고와 같은 열린 공고 줄로 지금 고르고, 보인 값을 장부에 남긴다(ADR 0068). 열린 공고 스냅숏에 아직(또는 이미) 없으면 마감 뒤
      // 경로로 간다 — 다른 재료로 지금 고르면 넣을 공고와 다른 값이 나온다.
      const open = (await openAuctionsById(this.openAuctions, asOf, [auctionAttemptId])).auctions[0];
      if (open !== undefined) {
        const computed = await this.rows.compute({
          workspaceId,
          month: kstMonthOf(asOf),
          asOf,
          auctions: [noticeValueAuctionOfOpen(open)],
          businessIds: businesses.map((business) => business.registeredBusinessId),
          includeValueModels: false,
        });
        await this.ledger.record({ workspaceId, servedAt: asOf, entries: computed.ledgerEntries });
        return cellsOf(computed.rows[0]?.businesses ?? [], "live");
      }
    }
    // 마감 시각을 모르면 "마감 전에 보인 값"도 "마감 시각의 재료"도 정할 수 없다.
    if (closesAt === null) return new Map();
    const served = await this.facts.lastServedBefore({
      workspaceId,
      auctionAttemptId,
      before: closesAt,
      supplierPartyIds: businesses.flatMap((business) => (business.supplierPartyId === null ? [] : [business.supplierPartyId])),
    });
    const result = new Map<bigint, BeforeOpeningEatbidRecord>();
    const unserved: MyLedgerBusiness[] = [];
    for (const business of businesses) {
      const record = servedFor(business, served);
      if (record === undefined) unserved.push(business);
      else result.set(business.registeredBusinessId, servedValueOf(record, auction.baseAmount));
    }
    if (unserved.length === 0) return result;
    // 장부에 없는 사업장만 마감 시각 기준으로 고른다: 그 달의 학습 값, 마감 전 마지막 참여 수. 장부에는 남기지 않는다.
    const computed = await this.rows.compute({
      workspaceId,
      month: kstMonthOf(closesAt),
      asOf: closesAt,
      auctions: [atCloseAuctionOf(auction, auctionAttemptId, closesAt)],
      businessIds: unserved.map((business) => business.registeredBusinessId),
      includeValueModels: false,
    });
    for (const [id, cell] of cellsOf(computed.rows[0]?.businesses ?? [], "at-close")) result.set(id, cell);
    return result;
  }
}

/**
 * 사업장 하나가 마감 전에 본 값이다. 업체로 이어진 사업장은 그 업체 줄(학습·구간·업체 맞춤)이 앞서고, 없으면 전국 규칙 계정 줄이다 — 자기 값이 없는
 * 사업장이 받는 값이 전국 규칙 1순위라서다. 업체로 이어지지 않은 사업장은 전국 규칙 줄만 본다.
 */
function servedFor(business: MyLedgerBusiness, served: readonly ServedValueRecord[]): ServedValueRecord | undefined {
  const own = business.supplierPartyId === null ? undefined : served.find((record) => record.supplierPartyId === business.supplierPartyId);
  return own ?? served.find((record) => record.supplierPartyId === null);
}

/** 장부의 %에서 금액을 다시 셈한다 — 화면이 보인 금액과 같은 올림 규칙(`ledgerAmount`)이다. */
function servedValueOf(record: ServedValueRecord, baseAmount: Money): BeforeOpeningEatbidRecord {
  return {
    kind: "value",
    modelId: METHOD_MODEL[record.method],
    position: { amount: ledgerAmount(baseAmount, record.baseRelativeRate), baseRelativeRate: record.baseRelativeRate },
    nationalReason: null,
    basis: "served-before-close",
  };
}

/** 마감 시각의 재료다. 참여 수는 마감 전에 관측한 마지막 값만 쓴다 — 마감 뒤 관측은 그때 화면이 알 수 없었다. */
function atCloseAuctionOf(auction: AuctionRecord, auctionAttemptId: bigint, closesAt: Temporal.Instant): NoticeValueAuction {
  const latest = auction.participation?.latest ?? null;
  const participation = latest !== null && Temporal.Instant.compare(latest.observedAt, closesAt) < 0 ? latest : null;
  return { auctionAttemptId, baseAmount: auction.baseAmount, floorRate: auction.terms?.floorRate ?? null, participation, closesAt };
}

function cellsOf(
  cells: readonly { readonly registeredBusinessId: bigint; readonly cell: NoticeValueCellRecord }[],
  basis: Exclude<BeforeOpeningBasis, "served-before-close">,
): ReadonlyMap<bigint, BeforeOpeningEatbidRecord> {
  return new Map(cells.map((entry) => [entry.registeredBusinessId, eatbidOfCell(entry.cell, basis)]));
}

function eatbidOfCell(cell: NoticeValueCellRecord, basis: Exclude<BeforeOpeningBasis, "served-before-close">): BeforeOpeningEatbidRecord {
  if (cell.kind !== "value") return { kind: cell.kind };
  return {
    kind: "value",
    modelId: modelOf(cell.value),
    position: { amount: cell.value.position.amount, baseRelativeRate: cell.value.position.baseRelativeRate },
    nationalReason: cell.nationalReason,
    basis,
  };
}

function modelOf(value: Extract<BusinessValueRecord, { readonly kind: "value" }>): BeforeOpeningModelId {
  return METHOD_MODEL[value.method];
}
