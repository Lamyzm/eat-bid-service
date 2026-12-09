// 학습 맞춤 결정 시험이 계정의 학습 업체(ADR 0089 결정 4)를 DB 없이 고정하는 stub이다. 값 판정은 번호 연결을 보지 않아(#473)
// 모든 사업장이 값을 받는다. 학습 업체는 시험이 정한다.
import type { RegisteredBusinessRecord } from "../src/modules/account/application/account-repository";
import type { AccountLearnedFirmReader } from "../src/modules/procurement/application/account-learned-firm";

export type AccountLearnedFirmGate = Pick<AccountLearnedFirmReader, "readForValues">;

export function accountLearnedFirm(options: {
  /** 계정의 사업장이다. 등록 순이다. */
  readonly businesses: readonly RegisteredBusinessRecord[];
  /** 계정의 학습 업체다. null이면 값을 받는 사업장이 없어 학습 맞춤이 없다. "unreadable"이면 읽는 순간 실패한다. */
  readonly learnedFirm: bigint | null | "unreadable";
  readonly reads?: number[];
}): AccountLearnedFirmGate {
  return {
    readForValues: async () => {
      options.reads?.push(1);
      if (options.learnedFirm === "unreadable") throw new Error("학습 지정·번호 연결 표에 닿지 못했다");
      const businesses = options.businesses.map((business) => {
        const supplierPartyId = business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null;
        return {
          registeredBusinessId: business.registeredBusinessId,
          businessNumber: business.businessNumber,
          supplierPartyId,
          holds: true,
        };
      });
      return {
        businesses,
        designation: null,
        learnedFirm: options.learnedFirm === null ? null : { supplierPartyId: options.learnedFirm, source: "designated" },
      };
    },
  };
}
