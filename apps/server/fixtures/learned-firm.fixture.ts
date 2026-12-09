// 학습 맞춤 결정 시험이 계정의 학습 업체·번호 연결 판정(ADR 0089 결정 3·4)을 DB 없이 고정하는 stub이다. 판정 규칙 자체는
// `number-holding` 시험이 지킨다. 여기서는 그 결과(학습 업체, 사업장마다 값을 받는가)를 시험이 정한다.
import type { RegisteredBusinessRecord } from "../src/modules/account/application/account-repository";
import type { AccountLearnedFirmReader } from "../src/modules/procurement/application/account-learned-firm";

export type AccountLearnedFirmGate = Pick<AccountLearnedFirmReader, "read">;

export function accountLearnedFirm(options: {
  /** 계정의 사업장이다. 등록 순이다. */
  readonly businesses: readonly RegisteredBusinessRecord[];
  /** 계정의 학습 업체다. null이면 값을 받는 사업장이 없어 학습 맞춤이 없다. "unreadable"이면 읽는 순간 실패한다. */
  readonly learnedFirm: bigint | null | "unreadable";
  /** 그 번호의 값을 다른 계정이 받는 사업장의 업체다. */
  readonly heldElsewhere?: readonly bigint[];
  readonly reads?: number[];
}): AccountLearnedFirmGate {
  return {
    read: async () => {
      options.reads?.push(1);
      if (options.learnedFirm === "unreadable") throw new Error("학습 지정·번호 연결 표에 닿지 못했다");
      const businesses = options.businesses.map((business) => {
        const supplierPartyId = business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null;
        return {
          registeredBusinessId: business.registeredBusinessId,
          businessNumber: business.businessNumber,
          supplierPartyId,
          holds: supplierPartyId === null || !(options.heldElsewhere ?? []).includes(supplierPartyId),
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
