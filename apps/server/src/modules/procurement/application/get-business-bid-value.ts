/**
 * @module 책임: 확장 사이드 패널이 묻는 "등록 사업장 하나가 eaT 공고번호 하나에 넣을 값"을, 등록 소유 판정·열린 공고 찾기·오늘 투찰과
 * 같은 학습 맞춤 결정·공고 배정 확인으로 정하고 보인 값을 화면 장부에 남기는 use case를 소유한다(#270, ADR 0071·0076·0078).
 *
 * 값을 새로 고르지 않는다. 오늘 투찰의 학습 칸과 같은 결정(`DecideLearnedPick`)을 공고 하나에 쓴다 — 두 화면이 같은 공고에 다른 값을
 * 보이면 사장님은 어느 값을 넣어야 할지 모른다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../account/application/account-repository";
import type { RegisteredBusinessLookup, RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { CheckAuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import { kstMonthOf } from "../domain/kst-month";
import { businessValueDisplayEntries, type BidDisplayLedger } from "./bid-display-ledger";
import { learnedPickFor, type DecideLearnedPick, type LearnedFirmCellRecord } from "./decide-learned-pick";
import { ProcurementDependencyUnavailable } from "./failures";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";

/** 공고번호 하나로 찾는 열린 공고는 많아야 한둘이다. 검색은 부분일치라 다른 번호를 품은 행이 섞일 수 있어 넉넉히 받고 정확히 거른다. */
const LOOKUP_LIMIT = 20;

export interface GetBusinessBidValueInput {
  readonly principal: ResolvedPrincipal;
  readonly registeredBusinessId: bigint;
  /** eaT 화면에서 읽은 공고번호-차수다. 계약 schema가 꼴을 이미 확인했다. */
  readonly bidNo: string;
}

/**
 * `value`가 null이면 이 공고는 학습 맞춤 칸이 없는 공고다 — 하한율이 90이 아니거나 기초금액이 관측되지 않았다(ADR 0076 결정 1).
 * 학습 칸이 `not-applicable`이어도 값이 없다는 점은 같지만 까닭이 칸에 남는다.
 */
export type BusinessBidValueRecord =
  | { readonly state: "auction-not-found" }
  | { readonly state: "business-not-enabled"; readonly auction: OpenAuctionRecord }
  | { readonly state: "evaluated"; readonly auction: OpenAuctionRecord; readonly value: LearnedFirmCellRecord | null };

type Ownership =
  | { readonly kind: "not-found" }
  | { readonly kind: "forbidden" }
  /** 원본에서 아직 관측되지 않았거나 한 번호가 여러 업체를 가리키면 업체를 정할 수 없다. 값을 받지 않는 사업장으로 다룬다. */
  | { readonly kind: "owned"; readonly supplierPartyId: bigint | null };

function ownershipOf(lookup: RegisteredBusinessLookup): Ownership {
  if (lookup.kind === "not-found" || lookup.kind === "forbidden") return { kind: lookup.kind };
  if (lookup.kind === "evidence-conflict") return { kind: "owned", supplierPartyId: null };
  return {
    kind: "owned",
    supplierPartyId: lookup.business.supplier.kind === "linked" ? lookup.business.supplier.supplierPartyId : null,
  };
}

export class GetBusinessBidValue {
  constructor(
    private readonly readSnapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly auctions: OpenAuctionReader,
    private readonly decideLearnedPick: DecideLearnedPick,
    private readonly clock: Clock,
    private readonly ledger: BidDisplayLedger,
    private readonly amountAccess: Pick<CheckAuctionAmountAccess, "forWorkspace">,
  ) {}

  execute(input: GetBusinessBidValueInput): Effect.Effect<
    BusinessBidValueRecord,
    ProcurementDependencyUnavailable | RegisteredBusinessNotFound | RegisteredBusinessForbidden
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessNotFound || cause instanceof RegisteredBusinessForbidden
        ? cause
        : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetBusinessBidValueInput): Promise<BusinessBidValueRecord> {
    // 요청당 한 번 읽는다. 열림 판정과 맞춤 달이 같은 기준 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const workspaceId = input.principal.workspace.workspaceId;
    // 소유 판정을 공고보다 먼저 한다. 남의 사업장 id로 물었을 때 공고 유무가 응답 status로 새지 않는다.
    const ownership = ownershipOf(await this.readSnapshot.run((snapshot) =>
      this.businesses.find(snapshot, { workspaceId, registeredBusinessId: input.registeredBusinessId })));
    if (ownership.kind === "not-found") throw new RegisteredBusinessNotFound();
    if (ownership.kind === "forbidden") throw new RegisteredBusinessForbidden();

    const auction = await this.findOpenAuction(asOf, input.bidNo);
    if (auction === null) return { state: "auction-not-found" };
    if (ownership.supplierPartyId === null) return { state: "business-not-enabled", auction };

    const { baseAmount, floorRate } = auction;
    // 스위치와 등록 연결은 결정이 한 스냅샷에서 본다. 위 소유 판정과 시점이 갈려도 결정은 그 순간 켜진 업체로만 값을 낸다.
    // 기초금액이 없는 공고는 값 표를 묻지 않지만 결정은 부른다 — 값을 받지 않는 사업장이라는 사실이 공고 사정보다 먼저다.
    const decision = await this.decideLearnedPick.decide({
      scope: { kind: "workspace", workspaceId },
      month: kstMonthOf(asOf),
      auctionAttemptIds: baseAmount === null ? [] : [auction.auctionAttemptId],
    });
    // 학습 맞춤은 워크스페이스마다 한 업체에만 켠다(ADR 0076 결정 7). 다른 사업장에 지금 계산식 값을 내면 사장님이 그 값을
    // 학습 값으로 읽는다 — 다른 사업장 값의 셀 방법은 화면 결정(PDR-0013)이 정할 때까지 내지 않는다.
    if (decision.kind === "off" || decision.supplierPartyId !== ownership.supplierPartyId) {
      return { state: "business-not-enabled", auction };
    }
    // 기초금액이 없으면 어느 방법도 금액을 만들 수 없다.
    if (baseAmount === null) return { state: "evaluated", auction, value: null };
    // 순서가 권한 경계다(ADR 0071 결정 3): 배정을 확인·기록한 뒤에만 금액을 만들고, 응답한 값을 장부에 남긴다. 학습 맞춤이 켜진
    // 업체여도 그 공고를 이 워크스페이스의 시장 자리가 맡지 않았으면 값을 내지 않는다 — 공고당 한 곳만 받아야 값의 효과가 남는다.
    const access = (await this.amountAccess.forWorkspace({ workspaceId, auctionAttemptIds: [auction.auctionAttemptId] }))
      .get(auction.auctionAttemptId);
    // 까닭(자리 없음·다른 곳이 맡음·판정 실패)은 지금 확장 패널이 아는 상태가 없어 "값을 받지 않는 사업장"으로 닫는다. 새 state를
    // 응답에 더하면 배포된 확장이 응답을 통째로 거부한다 — 까닭을 싣는 갈래는 패널과 함께 opt-in으로 더한다(#271).
    if (access?.kind !== "granted") return { state: "business-not-enabled", auction };
    const cell = learnedPickFor(decision, { auctionAttemptId: auction.auctionAttemptId, baseAmount, floorRate });
    if (cell === null) return { state: "evaluated", auction, value: null };
    if (floorRate !== null) {
      // 장부는 던지지 않는다 — 실패해도 이 응답은 그대로 나간다(ADR 0068).
      await this.ledger.record({
        workspaceId,
        servedAt: asOf,
        entries: businessValueDisplayEntries(auction.auctionAttemptId, floorRate, decision, cell.firm),
      });
    }
    return { state: "evaluated", auction, value: cell.firm };
  }

  /**
   * 열린 공고 스냅샷에서 공고번호가 정확히 같은 공고 하나를 찾는다. 둘 이상이면 고르지 않는다 — 한 번호가 두 공고를 가리키는 것은
   * 관측 이상이고, 하나를 골라 값을 내면 다른 공고의 값을 넣게 된다(AGENTS 3).
   */
  private async findOpenAuction(asOf: Temporal.Instant, bidNo: string): Promise<OpenAuctionRecord | null> {
    const listing = await this.auctions.listOpen({
      asOf,
      sidoCodeValueId: null,
      sigunguCodeValueIds: null,
      includeUnknownRegion: false,
      eligibilityAreaCodeValueIds: null,
      itemAtoms: null,
      includeUnknownItem: false,
      searchText: bidNo,
      onlyWithoutBids: false,
      closesWithinHours: null,
      closesOnKst: null,
      announcedOnKst: null,
      baseAmountMin: null,
      baseAmountMax: null,
      cursor: null,
      limit: LOOKUP_LIMIT,
    });
    if (listing.kind !== "page") throw new Error("cursor 없이 보낸 목록 조회가 cursor 오류를 냈다");
    const matches = listing.page.auctions.filter((candidate) => candidate.displayBidNo === bidNo);
    return matches.length === 1 ? matches[0]! : null;
  }
}
