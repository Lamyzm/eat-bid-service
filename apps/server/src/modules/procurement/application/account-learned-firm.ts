/**
 * @module 책임: 한 계정의 등록 사업장과 학습 지정에서 계정의 학습 업체를 읽는다(ADR 0089 결정 4).
 *
 * 값 판정과 학습 지정이 이 읽기 하나를 함께 쓴다. 번호 연결은 보지 않는다. 같은 번호가 여러 계정에 있어도 막지 않고 운영자가 보고 조치한다는
 * 사용자 결정(2026-12-09, #473)이라, 이용권이 있는 계정은 자기 계정에 등록한 업체 값을 다 받는다.
 */
import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { learnedFirmOf, type AccountBusiness, type LearnedFirm } from "../domain/number-holding";
import type { LearnedPickDesignationRecord, LearnedPickDesignationStore } from "./learned-pick-designation-store";

export interface AccountLearnedFirm {
  readonly businesses: readonly (AccountBusiness & { readonly businessNumber: string })[];
  readonly designation: LearnedPickDesignationRecord | null;
  readonly learnedFirm: LearnedFirm | null;
}

export class AccountLearnedFirmReader {
  constructor(
    private readonly businesses: RegisteredBusinessReader,
    private readonly designations: LearnedPickDesignationStore,
  ) {}

  /** 값 판정용으로 읽는다. 다른 계정에 같은 번호가 있어도, 그 번호가 다른 계정의 묶음에 들어도 이 계정의 값을 줄이지 않는다(#473). */
  async readForValues(transaction: TransactionHandle, workspaceId: bigint): Promise<AccountLearnedFirm> {
    const [registered, designation] = await Promise.all([
      this.businesses.list(transaction, workspaceId),
      this.designations.findCurrent(transaction, workspaceId),
    ]);
    const businesses = registered.map((business) => ({
      registeredBusinessId: business.registeredBusinessId,
      businessNumber: business.businessNumber,
      supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
    }));
    return { businesses, designation, learnedFirm: learnedFirmOf(businesses, designation?.supplierPartyId ?? null) };
  }
}
