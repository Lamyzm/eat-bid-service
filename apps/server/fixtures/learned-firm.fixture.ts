// 학습 맞춤 결정 시험이 계정의 등록 사업장을 DB 없이 고정하는 stub이다. 계정이 등록한 사업장은 모두 자기 업체의 값을 받으므로(#827)
// 값 받는 업체를 고르는 지정은 싣지 않는다 — 결정은 사업장 목록만 본다.
import type { RegisteredBusinessRecord } from "../src/modules/account/application/account-repository";
import type { AccountLearnedFirmReader } from "../src/modules/procurement/application/account-learned-firm";

export type AccountLearnedFirmGate = Pick<AccountLearnedFirmReader, "readForValues">;

export function accountLearnedFirm(options: {
  /** 계정의 사업장이다. 등록 순이다. */
  readonly businesses: readonly RegisteredBusinessRecord[];
  /** 참이면 읽는 순간 실패한다. */
  readonly unreadable?: boolean;
  readonly reads?: number[];
}): AccountLearnedFirmGate {
  return {
    readForValues: async () => {
      options.reads?.push(1);
      if (options.unreadable === true) throw new Error("등록·번호 연결 표에 닿지 못했다");
      const businesses = options.businesses.map((business) => ({
        registeredBusinessId: business.registeredBusinessId,
        businessNumber: business.businessNumber,
        supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
        holds: true,
      }));
      return { businesses, designation: null, learnedFirm: null };
    },
  };
}
