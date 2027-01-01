/**
 * @module 책임: 공고 상세 개찰 전(개찰 전·명단 대기) 칸에서 사업장마다 넣은 금액과 eatbid 값 한 칸을 정한다 — 마감 전에는 넣을 공고와 같은 값을
 * 지금 고르고, 마감 뒤에는 다시 고르지 않고 그 사업장이 받은 번호의 값, 화면 장부에 마감 전 보인 마지막 값, 마감 시각 기준으로 고른 값 순서로 낸다(#1245 D2).
 *
 * 마감 뒤에 지금 다시 고르면 이용권·달·참여 수가 바뀐 값이 나와 "그때 받은 값"이 아니게 된다. 그래서 마감 뒤에는 기록이 권위다. 배정
 * 기록이 먼저다 — 장부의 전국 줄은 계정에 하나라 사업장마다 다른 값을 말하지 못한다(ADR 0148). 배정도 장부도 없을 때만 마감 시각의 재료(그
 * 달·마감 전 마지막 참여 수)로 고른다. 마감 전 경로는 지금 보인 값이라 화면 장부(`app.bid_display_record`)에 남기고, 마감 뒤
 * 경로는 남기지 않는다 — 그때 보인 값이 아니다.
 *
 * 명단이 나온 뒤의 칸은 보인 값만 쓴다(`servedBeforeClose`, #1617). 마감 뒤 규칙에서 마감 시각 기준으로 고른 값만 뺀 것이라 여기서 함께 정한다.
 */
import { Temporal, type BaseRelativeBidRate, type Money } from "@eatbid/domain";

import type { AuctionRecord } from "../../application/auction-reader";
import { ledgerAmount, submittedValueOf, type LedgerValue } from "../../application/auction-ledger-row";
import type { BidBoardNationalReason } from "../../application/bid-board-cells";
import type { BidDisplayLedger } from "../../application/bid-display-ledger";
import { METHOD_MODEL, type BusinessValueRecord } from "../../application/decide-business-value";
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
import type { BeforeOpeningFactReader, ServedValueRecord } from "./before-opening-fact-reader";

/**
 * 개찰 전 칸 규칙의 판이다. 갈래(지금·배정 기록·장부·마감 시각)의 순서, 방식 id 대응, 그리고 넣을 공고와 함께 쓰는 칸 규칙(`notice-value-cells`의 이용권 문·
 * 하한 88%)을 바꾸면 올린다 — 그 칸 규칙을 바꾸면 넣을 공고의 판(`notice-values-…`)도 함께 올린다(AGENTS 7).
 */
export const BEFORE_OPENING_CALCULATION_VERSION = "before-opening-2";

/** 화면이 그 값에 붙일 방식이다. 학습(K2)·구간(V6)·업체 맞춤(B0)·전국 규칙이다. */
export type BeforeOpeningModelId = "k2" | "v6" | "b0" | "national";

/** 값이 어디서 왔는가다: 지금 고름, 이 계정 화면에 마감 전에 보인 마지막 값, 보인 기록이 없어 받은 번호나 마감 시각 기준으로 고른 값. */
export type BeforeOpeningBasis = "live" | "served-before-close" | "at-close";

export type BeforeOpeningEatbidRecord =
  | {
    readonly kind: "value";
    readonly modelId: BeforeOpeningModelId;
    readonly position: { readonly amount: Money; readonly baseRelativeRate: BaseRelativeBidRate };
    /** 전국 규칙 값이면 물러선 까닭이다. 장부는 까닭을 남기지 않아, 장부 값에는 마감 시각 기준으로 고른 결과의 까닭을 붙이고 없으면 null이다. */
    readonly nationalReason: BidBoardNationalReason | null;
    readonly basis: BeforeOpeningBasis;
    /** 이 사업장에 배정해 기록한 값이다(ADR 0142). 계정 장부의 전국 줄보다 앞선다. 공개 응답에는 나가지 않는다. */
    readonly assigned?: true;
  }
  | { readonly kind: "floor-rate-excluded" | "no-pass" | "not-offered" }
  /** `readFailed`면 재료를 읽지 못해 자기 값이 있었는지 모른다(`BusinessValueRecord`). 공개 응답에는 나가지 않는다. */
  | { readonly kind: "not-computed"; readonly readFailed?: true };

export interface BeforeOpeningRowRecord {
  readonly registeredBusinessId: bigint;
  /** 확장이 본 마지막 넣은 금액이다(기초금액 대비 %와 원). 본 적 없으면 null이다. */
  readonly bid: LedgerValue | null;
  readonly eatbid: BeforeOpeningEatbidRecord;
}

/** 개찰 전 칸 하나다. 사업장마다(받은 순서) 한 줄과 그 줄을 만든 규칙의 판이다. */
export interface BeforeOpeningRecord {
  readonly rows: readonly BeforeOpeningRowRecord[];
  readonly calculationVersion: string;
}

const NOT_COMPUTED: BeforeOpeningEatbidRecord = { kind: "not-computed" };

type EatbidByBusiness = ReadonlyMap<bigint, BeforeOpeningEatbidRecord>;

/** 화면 장부에서 읽은 마감 전에 보인 값이다. */
interface LedgerServed {
  /** 물은 사업장의 업체 줄과 계정의 전국 줄 전부이고, 나중에 보인 것이 앞이다. */
  readonly shown: readonly ServedValueRecord[];
  /** 사업장마다 그 업체 줄 가운데 마지막에 보인 것이다. */
  readonly own: ReadonlyMap<bigint, ServedValueRecord>;
  /** 마지막에 보인 전국 규칙 줄이다. 계정에 하나라 어느 사업장이 봤는지는 말하지 않는다. */
  readonly national: ServedValueRecord | undefined;
}

interface BeforeOpeningInput {
  readonly workspaceId: bigint;
  readonly auction: AuctionRecord;
  readonly asOf: Temporal.Instant;
  readonly businesses: readonly MyLedgerBusiness[];
}

export class DecideBeforeOpeningValues {
  constructor(
    private readonly openAuctions: OpenAuctionReader,
    private readonly rows: Pick<ComputeNoticeValueRows, "compute">,
    private readonly facts: BeforeOpeningFactReader,
    private readonly ledger: BidDisplayLedger,
  ) {}

  /**
   * 사업장마다 한 줄(받은 순서 그대로)이다. 사업장이 없으면 빈 줄이다. **마감 전이면 보인 값을 화면 장부에 남긴다**(ADR 0068) — 조회지만 장부 쓰기가
   * 따른다. 장부 쓰기는 실패해도 던지지 않는 장부(`QuietBidDisplayLedger`)를 받는다.
   */
  async decide(input: BeforeOpeningInput): Promise<BeforeOpeningRecord> {
    const { auction, businesses } = input;
    if (businesses.length === 0) return { rows: [], calculationVersion: BEFORE_OPENING_CALCULATION_VERSION };
    const auctionAttemptId = BigInt(auction.auctionId);
    const [submitted, eatbid] = await Promise.all([
      this.facts.submittedAmounts({ registeredBusinessIds: businesses.map((business) => business.registeredBusinessId), auctionAttemptId }),
      this.eatbidOf(input, auctionAttemptId),
    ]);
    return {
      rows: businesses.map((business) => {
        const amount = submitted.get(business.registeredBusinessId);
        return {
          registeredBusinessId: business.registeredBusinessId,
          bid: amount === undefined ? null : submittedValueOf(amount, auction.baseAmount),
          eatbid: eatbid.get(business.registeredBusinessId) ?? NOT_COMPUTED,
        };
      }),
      calculationVersion: BEFORE_OPENING_CALCULATION_VERSION,
    };
  }

  /**
   * 사업장마다 마감 전에 마지막으로 본 값이다. 본 값이 없으면 map에 없다. 받은 번호의 값은 싣지 않는다. 부르는 쪽이 `ReceivedValues`로 찾는다.
   *
   * 고르는 규칙은 마감 뒤 칸(`afterCloseOf`)의 2·3과 같고, 마감 시각 기준으로 고른 값은 보인 적이 없어 뺀다. 그래서 전국 줄이 그 사업장이 본 값인지
   * 가려야 할 때만 다시 고른다. 마감 시각을 모르면 언제까지가 마감 전인지 말할 수 없어 아무 값도 내지 않는다.
   */
  async servedBeforeClose(input: Omit<BeforeOpeningInput, "asOf">): Promise<ReadonlyMap<bigint, ServedValueRecord>> {
    const { auction, businesses } = input;
    const closesAt = auction.deadlineAt;
    if (closesAt === null || businesses.length === 0) return new Map();
    const auctionAttemptId = BigInt(auction.auctionId);
    const { own, national } = await this.ledgerServed(input, auctionAttemptId, closesAt);
    const undecided = businesses.filter(({ registeredBusinessId }) => !own.has(registeredBusinessId));
    if (national === undefined || undecided.length === 0) return own;
    const chosen = await this.chooseAtClose(input, auctionAttemptId, closesAt, undecided);
    return new Map([
      ...own,
      ...undecided.flatMap(({ registeredBusinessId }) =>
        isNational(chosen.get(registeredBusinessId) ?? NOT_COMPUTED) ? [[registeredBusinessId, national] as const] : []),
    ]);
  }

  /**
   * 갈래를 고른다. 마감 시각을 모르거나 아직 마감 전이면 지금 고르고, 마감 뒤면 장부와 마감 시각으로 간다. 마감 전인데 열린 공고 스냅숏에 없으면(아직
   * 수집 전, 취소) 값을 내지 않는다 — 다른 재료로 고르면 넣을 공고·확장과 다른 값이 되고, 앞으로 올 마감 시각을 "마감 시각 기준"이라고 부르게 된다.
   */
  private eatbidOf(input: BeforeOpeningInput, auctionAttemptId: bigint): Promise<EatbidByBusiness> {
    const closesAt = input.auction.deadlineAt;
    if (closesAt === null || Temporal.Instant.compare(input.asOf, closesAt) < 0) return this.liveOf(input, auctionAttemptId);
    return this.afterCloseOf(input, auctionAttemptId, closesAt);
  }

  /** 마감 전: 넣을 공고와 같은 열린 공고 줄로 지금 고르고, 사업장 칸이 보인 값을 장부에 남긴다. 공고 전체의 전국 값은 이 칸이 보이지 않아 남기지 않는다. */
  private async liveOf(input: BeforeOpeningInput, auctionAttemptId: bigint): Promise<EatbidByBusiness> {
    const { asOf, businesses, workspaceId } = input;
    const open = (await openAuctionsById(this.openAuctions, asOf, [auctionAttemptId])).auctions[0];
    if (open === undefined) return new Map();
    const computed = await this.rows.compute({
      workspaceId,
      month: kstMonthOf(asOf),
      asOf,
      auctions: [noticeValueAuctionOfOpen(open)],
      businessIds: businesses.map((business) => business.registeredBusinessId),
      includeValueModels: false,
      shownNational: false,
      purpose: "open",
    });
    await this.ledger.record({ workspaceId, servedAt: asOf, entries: computed.ledgerEntries });
    return cellsOf(computed.rows[0]?.businesses ?? [], "live");
  }

  /**
   * 마감 뒤: 다시 고르지 않고 장부의 마감 전 값을 낸다. 계정 장부의 전국 규칙 줄은 계정 안 어느 사업장이 전국 값을 봤다는 사실일 뿐 이 사업장이 봤다는
   * 뜻이 아니다 — 확장은 로그인한 사업장 하나의 줄만 남기고, 넣을 공고는 사업장 하나만 골라도 전국 값을 남긴다. 그래서 사업장마다 이렇게 정한다.
   * 1. 이 사업장이 받은 번호가 있으면 그 값이다. 번호는 같은 공고를 연 다른 계정의 요청으로도 정해지므로, 번호가 있다는 것만으로 이 계정이 봤다고 하지 않는다.
   *    장부에 그 번호의 값을 이 계정에 보인 줄이 있으면 `served-before-close`, 없으면 `at-close`다(ADR 0156 결정 2). 다른 값을 보인 줄은 세지 않는다.
   * 2. 업체 줄(학습·구간·업체 맞춤)이 있으면 마지막에 보인 값(`served-before-close`).
   * 3. 그 밖은 마감 시각 기준(그 달·마감 전 마지막 참여 수)으로 고른다. 자기 값(K2·V6·B0)이면 그 값(`at-close`), 아니면(전국 값이거나 값 없음) 전국
   *    줄이 있을 때 그 값에 고른 결과의 물러선 까닭을 붙이고, 없을 때 고른 결과를 그대로 낸다. 재료를 읽지 못한 칸은 전국 줄로 메우지 않는다 —
   *    자기 값이 있었는지 모르는 채 전국 값을 그 사업장이 받은 값이라고 말하게 된다(#1308). 값이 없는 칸도 메우지 않는다. 계산 중이던 사업장과
   *    자리 밖 공고에는 마감 전에도 값을 내지 않았고(ADR 0148 결정 1, ADR 0156 결정 4), 이용권이 끝난 계정은 배정을 읽지 않아 전국 줄이 이 사업장이 본 값인지
   *    알 수 없다.
   * 장부에는 남기지 않는다.
   */
  private async afterCloseOf(input: BeforeOpeningInput, auctionAttemptId: bigint, closesAt: Temporal.Instant): Promise<EatbidByBusiness> {
    const { auction: { baseAmount }, businesses } = input;
    const { shown, own, national } = await this.ledgerServed(input, auctionAttemptId, closesAt);
    const chosen = await this.chooseAtClose(input, auctionAttemptId, closesAt, businesses);
    return new Map(businesses.map(({ registeredBusinessId, supplierPartyId }) => {
      const cell = chosen.get(registeredBusinessId) ?? NOT_COMPUTED;
      if (cell.kind === "value" && cell.assigned === true) {
        return [registeredBusinessId, shown.some((record) => isSameValue(record, cell, supplierPartyId)) ? { ...cell, basis: "served-before-close" } : cell];
      }
      const seen = own.get(registeredBusinessId);
      if (seen !== undefined) return [registeredBusinessId, servedValueOf(seen, baseAmount, null)];
      if (national === undefined || !isNational(cell)) return [registeredBusinessId, cell];
      return [registeredBusinessId, servedValueOf(national, baseAmount, cell.nationalReason)];
    }));
  }

  /** 장부에서 마감 전에 보인 값을 읽는다. 업체로 이어지지 않은 사업장은 번호를 받았을 수 있어 여기서 전국 줄로 채우지 않는다. */
  private async ledgerServed(
    { workspaceId, businesses }: Pick<BeforeOpeningInput, "workspaceId" | "businesses">,
    auctionAttemptId: bigint,
    closesAt: Temporal.Instant,
  ): Promise<LedgerServed> {
    const shown = await this.facts.servedBefore({
      workspaceId,
      auctionAttemptId,
      before: closesAt,
      supplierPartyIds: businesses.flatMap((business) => (business.supplierPartyId === null ? [] : [business.supplierPartyId])),
    });
    const national = shown.find((record) => record.supplierPartyId === null);
    const own = new Map<bigint, ServedValueRecord>();
    for (const { registeredBusinessId, supplierPartyId } of businesses) {
      const last = supplierPartyId === null ? undefined : shown.find((record) => record.supplierPartyId === supplierPartyId);
      if (last !== undefined) own.set(registeredBusinessId, last);
    }
    return { shown, own, national };
  }

  /** 마감 시각 기준으로 고른다: 마감 시각의 KST 달 학습 값과 마감 전에 관측한 가장 나중 참여 수다. 마감 뒤 관측은 그때 화면이 알 수 없었다. */
  private async chooseAtClose(
    input: Pick<BeforeOpeningInput, "workspaceId" | "auction">,
    auctionAttemptId: bigint,
    closesAt: Temporal.Instant,
    businesses: readonly MyLedgerBusiness[],
  ): Promise<EatbidByBusiness> {
    const participation = await this.facts.participationBefore({ auctionAttemptId, before: closesAt });
    const auction: NoticeValueAuction = {
      auctionAttemptId,
      baseAmount: input.auction.baseAmount,
      floorRate: input.auction.terms?.floorRate ?? null,
      participation,
      closesAt,
    };
    const computed = await this.rows.compute({
      workspaceId: input.workspaceId,
      month: kstMonthOf(closesAt),
      asOf: closesAt,
      auctions: [auction],
      businessIds: businesses.map((business) => business.registeredBusinessId),
      includeValueModels: false,
      shownNational: false,
      purpose: "closed",
    });
    return cellsOf(computed.rows[0]?.businesses ?? [], "at-close");
  }
}

type ValueCell = Extract<BeforeOpeningEatbidRecord, { readonly kind: "value" }>;

/**
 * 이 장부 줄이 그 번호의 값을 보인 줄인가. 전국 규칙 1순위는 계정 줄로, K2로 고른 값은 그 업체 줄로 남고, 줄은 보인 비율마다 하나다. 그래서 비율까지 같아야
 * 그 값을 본 것이다. 줄을 남기지 않는 번호(전국 규칙의 다음 순위, 업체로 이어지지 않은 사업장의 나눈 값)는 봤는지 알 수 없어 거짓이다.
 */
function isSameValue(record: ServedValueRecord, cell: ValueCell, supplierPartyId: bigint | null): boolean {
  const ofCell = cell.modelId === "national" ? record.supplierPartyId === null : record.supplierPartyId !== null && record.supplierPartyId === supplierPartyId;
  return ofCell && record.baseRelativeRate === cell.position.baseRelativeRate;
}

/** 전국 값인 칸에서만 계정의 전국 줄을 그 사업장이 봤다고 말할 수 있다(위 3). 자기 값이 나오거나 값이 없으면 그렇게 말하지 않는다. */
function isNational(cell: BeforeOpeningEatbidRecord): cell is ValueCell {
  return cell.kind === "value" && cell.modelId === "national";
}

/** 장부의 %에서 금액을 다시 셈한다 — 화면이 보인 금액과 같은 올림 규칙(`ledgerAmount`)이다. 장부는 물러선 까닭을 남기지 않아 부르는 쪽이 넘긴다. */
function servedValueOf(record: ServedValueRecord, baseAmount: Money, nationalReason: BidBoardNationalReason | null): BeforeOpeningEatbidRecord {
  return {
    kind: "value",
    modelId: METHOD_MODEL[record.method] ?? "national",
    position: { amount: ledgerAmount(baseAmount, record.baseRelativeRate), baseRelativeRate: record.baseRelativeRate },
    nationalReason,
    basis: "served-before-close",
  };
}

function cellsOf(
  cells: readonly { readonly registeredBusinessId: bigint; readonly cell: NoticeValueCellRecord }[],
  basis: Exclude<BeforeOpeningBasis, "served-before-close">,
): ReadonlyMap<bigint, BeforeOpeningEatbidRecord> {
  return new Map(cells.map((entry) => [entry.registeredBusinessId, eatbidOfCell(entry.cell, basis)]));
}

function eatbidOfCell(cell: NoticeValueCellRecord, basis: Exclude<BeforeOpeningBasis, "served-before-close">): BeforeOpeningEatbidRecord {
  if (cell.kind !== "value") return cell;
  const assigned = cell.value.source.kind === "assigned";
  return {
    kind: "value",
    modelId: modelOf(cell.value),
    position: { amount: cell.value.position.amount, baseRelativeRate: cell.value.position.baseRelativeRate },
    nationalReason: cell.nationalReason,
    basis,
    ...(assigned ? { assigned: true as const } : {}),
  };
}

function modelOf(value: Extract<BusinessValueRecord, { readonly kind: "value" }>): BeforeOpeningModelId {
  return METHOD_MODEL[value.method] ?? "national";
}
