/**
 * @module 책임: 확장이 보낸 eaT 관측(판정·넣은 금액)을 등록 소유 판정과 열린 공고 찾기를 거쳐 그 사업장의 관측으로 남기는 use case를
 * 소유한다(ADR 0078 결정 7, #272).
 *
 * 값 조회와 달리 학습 맞춤 스위치·공고 배정을 보지 않는다. 사용자가 자기 eaT에서 본 자기 업체의 사실이라, 받을 자격이 아니라 등록
 * 소유가 경계다.
 */
import type { Clock, Money } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { BusinessEatObservationStore, EatBidAbility } from "./business-eat-observation-store";
import { ProcurementDependencyUnavailable } from "./failures";
import { findOpenAuctionByBidNo } from "./open-auction-by-bid-number";
import type { OpenAuctionReader } from "./open-auction-reader";

export interface RecordBusinessEatObservationInput {
  readonly principal: ResolvedPrincipal;
  readonly registeredBusinessId: bigint;
  /** eaT 화면에서 읽은 공고번호-차수다. 계약 schema가 꼴을 이미 확인했다. */
  readonly bidNo: string;
  readonly ability: EatBidAbility;
  readonly submittedAmount: Money | null;
}

export type RecordBusinessEatObservationResult = { readonly state: "recorded" } | { readonly state: "auction-not-found" };

export class RecordBusinessEatObservation {
  constructor(
    private readonly readSnapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly auctions: OpenAuctionReader,
    private readonly store: BusinessEatObservationStore,
    private readonly clock: Clock,
  ) {}

  execute(input: RecordBusinessEatObservationInput): Effect.Effect<
    RecordBusinessEatObservationResult,
    ProcurementDependencyUnavailable | RegisteredBusinessNotFound | RegisteredBusinessForbidden
  > {
    return Effect.tryPromise({
      try: () => this.record(input),
      catch: (cause) => cause instanceof RegisteredBusinessNotFound || cause instanceof RegisteredBusinessForbidden
        ? cause
        : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async record(input: RecordBusinessEatObservationInput): Promise<RecordBusinessEatObservationResult> {
    // 요청당 한 번 읽는다. 열림 판정과 관측 시각이 같은 기준 시각을 쓴다(AGENTS 17).
    const observedAt = this.clock.now();
    const workspaceId = input.principal.workspace.workspaceId;
    // 소유 판정을 공고보다 먼저 한다. 남의 사업장 id로 보냈을 때 공고 유무가 응답 status로 새지 않는다. 사업자번호 대조가 어긋난
    // 등록(evidence-conflict)도 이 워크스페이스의 등록이라 남긴다 — 관측은 등록에 붙고 원본 업체 연결에 기대지 않는다.
    const lookup = await this.readSnapshot.run((snapshot) =>
      this.businesses.find(snapshot, { workspaceId, registeredBusinessId: input.registeredBusinessId }));
    if (lookup.kind === "not-found") throw new RegisteredBusinessNotFound();
    if (lookup.kind === "forbidden") throw new RegisteredBusinessForbidden();

    const auction = await findOpenAuctionByBidNo(this.auctions, observedAt, input.bidNo);
    if (auction === null) return { state: "auction-not-found" };
    await this.store.record({
      workspaceId,
      registeredBusinessId: input.registeredBusinessId,
      auctionAttemptId: auction.auctionAttemptId,
      ability: input.ability,
      submittedAmount: input.submittedAmount,
      observedAt,
    });
    return { state: "recorded" };
  }
}
