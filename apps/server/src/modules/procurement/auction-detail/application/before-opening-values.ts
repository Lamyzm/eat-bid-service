/**
 * @module 책임: 공고 상세 개찰 전(개찰 전·명단 대기) 칸에서 사업장마다 넣은 금액과 eatbid 값 한 칸을 정한다 — 마감 전에는 넣을 공고와 같은 값을
 * 지금 고르고, 마감 뒤에는 이 계정이 마감 전에 본 값을 낸다. 본 값이 없을 때만 마감 시각 기준으로 고른 값을 낸다(#1245 D2).
 *
 * 마감 뒤에 지금 다시 고르면 이용권·달·참여 수가 바뀐 값이 나와 "그때 받은 값"이 아니게 된다. 그래서 마감 뒤에는 화면 장부(`app.bid_display_record`)가
 * 권위다. 마감 전 경로는 지금 보인 값이라 장부에 남기고, 마감 뒤 경로는 남기지 않는다 — 그때 보인 값이 아니다.
 *
 * 명단이 나온 뒤의 칸은 본 값만 쓴다(`servedBeforeClose`, #1617). 마감 뒤 규칙에서 마감 시각 기준으로 고른 값만 뺀 것이라 여기서 함께 정한다.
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
import type { ReceivedValues } from "../../shared/value-split/application/received-values";
import { hasSeenAnyTicket, isSeenTicket } from "../../shared/value-split/application/seen-ticket";
import { isSplitMethodVersion } from "../../shared/value-split/domain/plan-tickets";
import type { BeforeOpeningFactReader, ServedValueRecord } from "./before-opening-fact-reader";

/**
 * 개찰 전 칸 규칙의 판이다. 갈래(지금·배정 기록·장부·마감 시각)의 순서, 방식 id 대응, 그리고 넣을 공고와 함께 쓰는 칸 규칙(`notice-value-cells`의 이용권 문·
 * 하한 88%)을 바꾸면 올린다 — 그 칸 규칙을 바꾸면 넣을 공고의 판(`notice-values-…`)도 함께 올린다(AGENTS 7).
 */
export const BEFORE_OPENING_CALCULATION_VERSION = "before-opening-2";

/** 화면이 그 값에 붙일 방식이다. 학습(K2)·구간(V6)·업체 맞춤(B0)·전국 규칙이다. */
export type BeforeOpeningModelId = "k2" | "v6" | "b0" | "national";

/** 값이 어디서 왔는가다: 지금 고름, 이 계정 화면에 마감 전에 보인 값, 보인 기록이 없어 받은 번호나 마감 시각 기준으로 고른 값. */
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

/** 사업장 하나가 마감 전에 본 값이다. */
interface SeenValue {
  readonly line: ServedValueRecord;
  /** 이 사업장이 받은 번호의 값인가. */
  readonly assigned: boolean;
}

interface SeenBeforeClose {
  /** 이 계정의 화면이 번호를 하나라도 보였는가. 아니면 저장된 번호는 다른 고객이 공고를 열어 정해진 것이라 없는 것으로 본다(ADR 0156 결정 2). */
  readonly opened: boolean;
  /** 이 사업장이 봤다고 말할 수 있는 값이다. */
  readonly seen: ReadonlyMap<bigint, SeenValue>;
  /** 번호도 자기 줄도 없는 사업장이다. 계정의 전국 줄을 봤을 수 있다. */
  readonly undecided: ReadonlySet<bigint>;
  /** 계정 전체에 마지막으로 보인 전국 규칙 값이다. 계정에 하나라 어느 사업장이 봤는지는 말하지 않는다. */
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
    private readonly received: Pick<ReceivedValues, "read">,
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
   * 사업장마다 마감 전에 본 값이다. 본 값이 없으면 map에 없다. 고르는 규칙은 마감 뒤 칸(`afterCloseOf`)과 같고, 마감 시각 기준으로 고른 값은 보인 적이 없어
   * 뺀다. 마감 시각을 모르면 언제까지가 마감 전인지 말할 수 없어 아무 값도 내지 않는다.
   *
   * 그때 본 값은 지금의 이용권과 자리가 달라져도 그대로다. 그래서 전국 줄을 이 사업장이 본 것인지 가릴 때 지금의 이용권과 자리를 묻지 않는다.
   */
  async servedBeforeClose(input: Omit<BeforeOpeningInput, "asOf">): Promise<ReadonlyMap<bigint, ServedValueRecord>> {
    const { auction, businesses } = input;
    const closesAt = auction.deadlineAt;
    if (closesAt === null || businesses.length === 0) return new Map();
    const auctionAttemptId = BigInt(auction.auctionId);
    const { opened, seen, undecided, national } = await this.seenBeforeClose(input, auctionAttemptId, closesAt);
    const lines = new Map([...seen].map(([id, { line }]) => [id, line] as const));
    if (national === undefined || undecided.size === 0) return lines;
    const asked = businesses.filter(({ registeredBusinessId }) => undecided.has(registeredBusinessId));
    const chosen = await this.chooseAtClose(input, auctionAttemptId, closesAt, asked, { opened, ignoresAccess: true });
    for (const id of undecided) if (isNational(chosen.get(id) ?? NOT_COMPUTED)) lines.set(id, national);
    return lines;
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
      purpose: { kind: "open" },
    });
    await this.ledger.record({ workspaceId, servedAt: asOf, entries: computed.ledgerEntries });
    return cellsOf(computed.rows[0]?.businesses ?? [], "live");
  }

  /**
   * 마감 뒤: 사업장마다 이 순서로 정한다. 장부에는 남기지 않는다.
   * 1. 받은 번호를 이 계정이 봤으면 그 값이다.
   * 2. 그 업체의 줄이 있으면 마지막에 보인 값이다.
   * 3. 번호도 업체 줄도 없고 계정에 전국 줄이 있으면, 마감 시각 기준으로도 전국 값인 사업장만 그 줄의 값을 봤다고 본다. 전국 줄은 계정 안 어느 사업장이 봤다는
   *    사실일 뿐이다. 확장은 로그인한 사업장 하나의 줄만 남기고, 넣을 공고는 사업장 하나만 골라도 전국 값을 남긴다.
   * 4. 그 밖은 마감 시각 기준(그 달·마감 전 마지막 참여 수)으로 고른 결과 그대로다(`at-close`). 이 계정이 번호를 하나라도 본 공고면 보지 않은 형제의 번호도
   *    여기에 든다. 하나도 보지 않은 공고는 번호가 없는 공고와 똑같이 고른다(ADR 0156 결정 2). 재료를 읽지 못했거나 값이 없는 칸은 전국 줄로 메우지 않는다.
   *    자기 값이 있었는지 모르는 채 전국 값을 그 사업장이 받은 값이라고 말하게 된다(#1308·#1551).
   */
  private async afterCloseOf(input: BeforeOpeningInput, auctionAttemptId: bigint, closesAt: Temporal.Instant): Promise<EatbidByBusiness> {
    const { auction: { baseAmount }, businesses } = input;
    const { opened, seen, undecided, national } = await this.seenBeforeClose(input, auctionAttemptId, closesAt);
    const chosen = await this.chooseAtClose(input, auctionAttemptId, closesAt, businesses, { opened });
    return new Map(businesses.map(({ registeredBusinessId }) => {
      const cell = chosen.get(registeredBusinessId) ?? NOT_COMPUTED;
      const reason = isNational(cell) ? cell.nationalReason : null;
      const own = seen.get(registeredBusinessId);
      if (own !== undefined) return [registeredBusinessId, servedValueOf(own, baseAmount, reason)];
      if (national === undefined || !undecided.has(registeredBusinessId) || !isNational(cell)) return [registeredBusinessId, cell];
      return [registeredBusinessId, servedValueOf({ line: national, assigned: false }, baseAmount, reason)];
    }));
  }

  /** 장부의 마감 전 줄과 받은 번호를 견줘 사업장마다 본 값을 찾는다. */
  private async seenBeforeClose(
    { workspaceId, auction, businesses }: Omit<BeforeOpeningInput, "asOf">,
    auctionAttemptId: bigint,
    closesAt: Temporal.Instant,
  ): Promise<SeenBeforeClose> {
    const [shown, received] = await Promise.all([
      this.facts.servedBefore({ workspaceId, auctionAttemptId, before: closesAt }),
      this.received.read({ workspaceId, auctionAttemptId, baseAmount: auction.baseAmount }),
    ]);
    const opened = hasSeenAnyTicket(shown, received.all);
    const seen = new Map<bigint, SeenValue>();
    const undecided = new Set<bigint>();
    for (const { registeredBusinessId, supplierPartyId } of businesses) {
      const ticket = opened ? received.of(registeredBusinessId) : undefined;
      const ofTicket = ticket === undefined ? undefined : shown.find((line) => isSeenTicket(line, ticket, supplierPartyId));
      const line = ofTicket ?? (supplierPartyId === null ? undefined : shown.find((entry) => entry.supplierPartyId === supplierPartyId));
      if (line !== undefined) seen.set(registeredBusinessId, { line, assigned: ofTicket !== undefined });
      else if (ticket === undefined) undecided.add(registeredBusinessId);
    }
    return { opened, seen, undecided, national: shown.find(isAccountNational) };
  }

  /**
   * 마감 시각 기준으로 고른다: 마감 시각의 KST 달 학습 값과 마감 전에 관측한 가장 나중 참여 수다. 마감 뒤 관측은 그때 화면이 알 수 없었다. `ignoresAccess`면
   * 지금의 이용권과 자리를 묻지 않는다. 고른 금액을 화면에 내지 않고 전국 값이었는지만 볼 때 쓴다.
   */
  private async chooseAtClose(
    input: Pick<BeforeOpeningInput, "workspaceId" | "auction">,
    auctionAttemptId: bigint,
    closesAt: Temporal.Instant,
    businesses: readonly MyLedgerBusiness[],
    { opened, ...access }: { readonly opened: boolean; readonly ignoresAccess?: true },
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
      purpose: { kind: "closed", opened },
      ...access,
    });
    return cellsOf(computed.rows[0]?.businesses ?? [], "at-close");
  }
}

type ValueCell = Extract<BeforeOpeningEatbidRecord, { readonly kind: "value" }>;

/** 계정 전체에 보인 전국 규칙 줄이다. 업체로 이어지지 않은 사업장 하나가 받은 번호의 줄도 업체가 비지만, 그 사업장의 값이다. */
function isAccountNational({ supplierPartyId, method, methodVersion }: ServedValueRecord): boolean {
  return supplierPartyId === null && method === "national-rule" && !isSplitMethodVersion(methodVersion);
}

/** 전국 값인 칸에서만 계정의 전국 줄을 그 사업장이 봤다고 말할 수 있다. 자기 값이 나오거나 값이 없으면 그렇게 말하지 않는다. */
function isNational(cell: BeforeOpeningEatbidRecord): cell is ValueCell {
  return cell.kind === "value" && cell.modelId === "national";
}

/** 장부의 %에서 금액을 다시 셈한다 — 화면이 보인 금액과 같은 올림 규칙(`ledgerAmount`)이다. 장부는 물러선 까닭을 남기지 않아 부르는 쪽이 넘긴다. */
function servedValueOf({ line, assigned }: SeenValue, baseAmount: Money, nationalReason: BidBoardNationalReason | null): BeforeOpeningEatbidRecord {
  const modelId = METHOD_MODEL[line.method] ?? "national";
  return {
    kind: "value",
    modelId,
    position: { amount: ledgerAmount(baseAmount, line.baseRelativeRate), baseRelativeRate: line.baseRelativeRate },
    nationalReason: modelId === "national" ? nationalReason : null,
    basis: "served-before-close",
    ...(assigned ? { assigned: true as const } : {}),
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
