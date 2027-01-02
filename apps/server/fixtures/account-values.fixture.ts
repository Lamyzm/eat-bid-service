/**
 * 사업장 값 관문(`AccountValueGate`)의 시험용 구현이다. 번호표를 거치지 않고 사업장마다 자기 K2나 전국 규칙을 낸다. 나누는 규칙이 아니라 화면의 거름, 까닭,
 * 장부를 보는 시험이 쓴다. 업체 결정은 시험이 세운 `DecideLearnedPick`에 업체 하나씩 묻는다. 나눈 값을 화면까지 보는 시험은 `ticket-values.fixture.ts`의
 * 메모리 저장소를 쓴다.
 */
import { businessValueFor } from "../src/modules/procurement/application/decide-business-value";
import type { DecideLearnedPick, LearnedPickDecision } from "../src/modules/procurement/application/decide-learned-pick";
import { kstMonthOf } from "../src/modules/procurement/domain/kst-month";
import type { AccountValueGate } from "../src/modules/procurement/shared/value-split/application/account-value-gate";
import { AccountValues } from "../src/modules/procurement/shared/value-split/application/account-values";

export function ownAccountValues(learned: Pick<DecideLearnedPick, "decide">): AccountValueGate {
  return {
    decide: async ({ valued, rows, asOf }) => {
      const auctionAttemptIds = rows.filter(({ auction }) => auction.baseAmount !== null).map(({ auction }) => auction.auctionAttemptId);
      const decided = await Promise.all(valued.businesses.map(async (business): Promise<readonly [bigint, LearnedPickDecision]> => [
        business.registeredBusinessId,
        business.supplierPartyId === null
          ? { kind: "off" }
          : await learned.decide({ scope: { kind: "firm", supplierPartyId: business.supplierPartyId }, month: kstMonthOf(asOf), auctionAttemptIds }),
      ]));
      const decisions = new Map(decided);
      return new AccountValues(new Map(rows.map(({ auction, access, rule }) => [
        auction.auctionAttemptId,
        new Map(valued.businesses.map((business) => [
          business.registeredBusinessId,
          businessValueFor({ auction, business, access, learned: decisions.get(business.registeredBusinessId) ?? { kind: "off" }, rule }),
        ])),
      ])));
    },
  };
}
