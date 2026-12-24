/** @module 책임: 확장이 eaT 화면에서 읽은 공고번호로 마감된 공고를 찾는 port를 정의한다(#1389). */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";

export interface ClosedNoticeReader {
  /**
   * 이 사업장의 확장 관측과 이 업체의 명단 투찰 가운데 공고번호가 정확히 같은 공고 id다. 표시 번호에는 색인이 없어 전체 공고에서 찾지 않는다. 한 번호가
   * 공고 둘을 가리키면 둘 다 낸다. 고르지 않는 판단은 부르는 쪽이 한다(AGENTS 3).
   */
  findByBidNo(snapshot: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly registeredBusinessId: bigint;
    readonly supplierPartyId: bigint | null;
    readonly bidNo: string;
    /** 이 시각부터 개찰한 명단 투찰과 이 시각부터 남긴 관측만 본다. */
    readonly since: Temporal.Instant;
  }): Promise<readonly bigint[]>;
}
