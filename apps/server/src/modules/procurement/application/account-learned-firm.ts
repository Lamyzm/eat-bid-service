/**
 * @module 책임: 한 계정의 사업장마다 그 번호의 값을 받는지와 계정의 학습 업체를, 연결 계정 결정 하나를 가정으로 바꿔 끼울 수 있게 읽는다.
 *
 * 학습 업체 정하기·연결 계정 정하기·그 결과 미리 보기가 이 한 곳에서 같은 규칙(`number-holding`)으로 계산한다. 결정을 가정으로 바꿔
 * 끼우는 자리를 두는 이유는 "정하기 전에 다른 계정에 생길 일"을 실제로 쓰지 않고 같은 계산으로 보이기 위해서다(ADR 0089 결정 3).
 *
 * 값 판정과 학습 지정은 `readForValues`로 번호 연결을 보지 않고 읽는다. 같은 번호가 여러 계정에 있어도 막지 않고 운영자가 보고
 * 조치한다는 사용자 결정(2026-12-09, #473)이라, 이용권이 있는 계정은 자기 계정에 등록한 업체 값을 다 받는다.
 */
import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { learnedFirmOf, numberHolder, type AccountBusiness, type LearnedFirm } from "../domain/number-holding";
import type { LearnedPickDesignationRecord, LearnedPickDesignationStore } from "./learned-pick-designation-store";
import type { NumberLinkStore } from "./number-link-store";

/** 번호 하나의 연결 계정을 이 값으로 가정한다. null은 결정이 없는 상태다. */
export interface AssumedNumberLink {
  readonly businessNumber: string;
  readonly decidedWorkspaceId: bigint | null;
}

export interface AccountLearnedFirm {
  readonly businesses: readonly (AccountBusiness & { readonly businessNumber: string })[];
  readonly designation: LearnedPickDesignationRecord | null;
  readonly learnedFirm: LearnedFirm | null;
}

export class AccountLearnedFirmReader {
  constructor(
    private readonly businesses: RegisteredBusinessReader,
    private readonly links: NumberLinkStore,
    private readonly designations: LearnedPickDesignationStore,
  ) {}

  async read(transaction: TransactionHandle, workspaceId: bigint, assumed: AssumedNumberLink | null = null): Promise<AccountLearnedFirm> {
    const [registered, standings, designation] = await Promise.all([
      this.businesses.list(transaction, workspaceId),
      this.links.listStandings(transaction, workspaceId),
      this.designations.findCurrent(transaction, workspaceId),
    ]);
    const standingOf = new Map(standings.map((standing) => [standing.registeredBusinessId, standing]));
    const businesses = registered.map((business) => {
      const standing = standingOf.get(business.registeredBusinessId);
      const decided = assumed !== null && assumed.businessNumber === business.businessNumber
        ? assumed.decidedWorkspaceId
        : standing?.decidedWorkspaceId ?? null;
      // 두 조회가 같은 transaction이라 등록 목록과 자리 목록은 같은 등록을 본다. 자리가 없으면 혼자 등록한 번호로 읽는다.
      const registrations = standing?.registrations ?? [{ workspaceId, registeredBusinessId: business.registeredBusinessId }];
      return {
        registeredBusinessId: business.registeredBusinessId,
        businessNumber: business.businessNumber,
        supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
        holds: numberHolder(registrations, decided) === workspaceId,
      };
    });
    return { businesses, designation, learnedFirm: learnedFirmOf(businesses, designation?.supplierPartyId ?? null) };
  }

  /**
   * 값 판정용으로 읽는다. 모든 사업장이 값을 받는다(`holds: true`) — 다른 계정에 같은 번호가 있어도, 연결 계정이 다른 계정으로 정해져
   * 있어도 이 계정의 값을 줄이지 않는다(#473). 학습 업체 규칙(지정 > 첫 등록 사업장)은 그대로다.
   */
  async readForValues(transaction: TransactionHandle, workspaceId: bigint): Promise<AccountLearnedFirm> {
    const [registered, designation] = await Promise.all([
      this.businesses.list(transaction, workspaceId),
      this.designations.findCurrent(transaction, workspaceId),
    ]);
    const businesses = registered.map((business) => ({
      registeredBusinessId: business.registeredBusinessId,
      businessNumber: business.businessNumber,
      supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
      holds: true,
    }));
    return { businesses, designation, learnedFirm: learnedFirmOf(businesses, designation?.supplierPartyId ?? null) };
  }
}
