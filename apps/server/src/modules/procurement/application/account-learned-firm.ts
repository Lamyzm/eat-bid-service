/**
 * @module 책임: 한 계정의 등록 사업장과 학습 지정에서 계정의 학습 업체를 정하고 읽는다(ADR 0089 결정 4).
 *
 * 값 판정과 학습 지정이 같은 사업장 읽기를 함께 쓴다. 번호 연결은 보지 않는다. 같은 번호가 여러 계정에 있어도 막지 않고 운영자가 보고 조치한다는
 * 사용자 결정(2026-12-09, #473)이라, 이용권이 있는 계정은 자기 계정에 등록한 업체 값을 다 받는다.
 */
import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { LearnedPickDesignationRecord, LearnedPickDesignationStore } from "./learned-pick-designation-store";

/** 계정의 사업장 하나다. 등록 순서대로 온다. `supplierPartyId`는 서버 대조로 이어진 업체이고 없으면 null이다. */
export interface AccountBusiness {
  readonly registeredBusinessId: bigint;
  readonly supplierPartyId: bigint | null;
}

export type NumberedAccountBusiness = AccountBusiness & { readonly businessNumber: string };

export type LearnedFirm =
  | { readonly supplierPartyId: bigint; readonly source: "designated" }
  | { readonly supplierPartyId: bigint; readonly source: "first-business" };

/**
 * 계정의 학습 업체다. 명시 지정이 이 계정 사업장의 업체로 이어지면 그 업체이고, 아니면(지정이 없거나 그 사업장을 뺐으면) 업체가 이어진 첫 등록
 * 사업장의 업체다(ADR 0089 결정 4, 사용자 결정 A). 업체가 이어진 사업장이 없으면 null이다.
 */
export function learnedFirmOf(
  businesses: readonly AccountBusiness[],
  designatedSupplierPartyId: bigint | null,
): LearnedFirm | null {
  const linked = businesses.filter((business) => business.supplierPartyId !== null);
  if (designatedSupplierPartyId !== null && linked.some((business) => business.supplierPartyId === designatedSupplierPartyId)) {
    return { supplierPartyId: designatedSupplierPartyId, source: "designated" };
  }
  const first = linked[0]?.supplierPartyId;
  return first === undefined || first === null ? null : { supplierPartyId: first, source: "first-business" };
}

export interface AccountLearnedFirm {
  readonly businesses: readonly NumberedAccountBusiness[];
  readonly designation: LearnedPickDesignationRecord | null;
  readonly learnedFirm: LearnedFirm | null;
}

export class AccountLearnedFirmReader {
  constructor(
    private readonly businesses: RegisteredBusinessReader,
    private readonly designations: LearnedPickDesignationStore,
  ) {}

  /** 값을 받을 사업장이다. 지정은 어느 사업장의 값도 바꾸지 않아 읽지 않는다(#827). 다른 계정에 같은 번호가 있어도 빼지 않는다(#473). */
  async readBusinesses(transaction: TransactionHandle, workspaceId: bigint): Promise<readonly NumberedAccountBusiness[]> {
    return (await this.businesses.list(transaction, workspaceId)).map((business) => ({
      registeredBusinessId: business.registeredBusinessId,
      businessNumber: business.businessNumber,
      supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
    }));
  }

  /** 운영자가 지정을 바꿀 때 보는 계정의 학습 업체다. */
  async readDesignated(transaction: TransactionHandle, workspaceId: bigint): Promise<AccountLearnedFirm> {
    const [businesses, designation] = await Promise.all([
      this.readBusinesses(transaction, workspaceId),
      this.designations.findCurrent(transaction, workspaceId),
    ]);
    return { businesses, designation, learnedFirm: learnedFirmOf(businesses, designation?.supplierPartyId ?? null) };
  }
}
