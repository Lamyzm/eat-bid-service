/**
 * @module 책임: 사업자번호마다 묶음을 정할 사실(운영자 결정, 계정별 등록 기록, 이용권)을 호출자의 transaction 안에서 읽는 port를 정의한다(ADR 0148 결정 4).
 *
 * 묶음을 정하는 일은 하지 않는다. 읽은 사실은 `groupWorkspaceOf` 하나에 넘긴다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { NumberGroupFacts } from "../domain/number-group";

export interface NumberGroupReader {
  /**
   * 물은 번호마다 한 항목이다. 등록도 결정도 없는 번호는 빈 사실로 돌려준다. 등록 기록은 등록 순서대로다. 공고 한 화면이 번호 여러 개를 한 번에
   * 물으므로 번호가 몇 개든 조회는 한 번이다. 이용권은 `at`에 살아 있는지로 본다.
   */
  readFacts(transaction: TransactionHandle, query: {
    readonly businessNumbers: readonly string[];
    readonly at: Temporal.Instant;
  }): Promise<ReadonlyMap<string, NumberGroupFacts>>;
}
