/** 값 나누기 시험이 함께 쓰는 지어낸 계정(사업장·업체·K2 칸)과 공고 줄이다. 한 계정 안 나누기와 공고 전체 나누기 시험이 같은 재료를 쓴다. */
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { LearnedPickDecision, WorkspaceLearnedPick } from "../src/modules/procurement/application/decide-learned-pick";
import { marketPickWindowOf } from "../src/modules/procurement/application/decide-market-pick";
import { positionBids } from "../src/modules/procurement/domain/bid-position-rule";
import { kstMonth } from "../src/modules/procurement/domain/kst-month";
import type { MarketRound } from "../src/modules/procurement/domain/market-position-pick";
import type { AccountValueAuction } from "../src/modules/procurement/shared/value-split/application/account-value-request";
import type { AccountValueRecord } from "../src/modules/procurement/application/decide-business-value";
import { MemoryValueSplitStore } from "./account-values.fixture";
import { learnedModel } from "./get-my-bid-board.fixture";
import { firmRoundOf } from "./per-firm-readers";

export const NOW = Temporal.Instant.from("2026-12-06T01:00:00Z");
export const NINETY = bidRate(canonicalDecimal("90.000", 3));
export const won = (amount: string) => krw(canonicalDecimal(`${amount}.00`, 2));
/** 이번 달 맞춤의 최소 공고 수(70)를 넘긴 합성 회차다. */
export const market = Array.from({ length: 80 }, (_, index) => firmRoundOf({
  competitorRatios: [0.991 + (index % 7) / 1000, 0.997 + (index % 5) / 2000, 1.003].map((ratio) => ratio.toFixed(6)),
} as unknown as MarketRound, index));

export interface Shop {
  readonly id: bigint;
  /** 원본 업체다. null이면 아직 이어지지 않은 번호다. */
  readonly firm: bigint | null;
  /** 공고마다의 K2 칸이다. 없으면 자기 값이 없는 업체다. */
  readonly cell?: number;
  readonly unread?: boolean;
  readonly number?: string;
}

function decisionOf(shop: Shop, auctions: readonly bigint[]): LearnedPickDecision {
  return {
    kind: "on",
    supplierPartyId: shop.firm!,
    linked: true,
    values: shop.unread === true ? null : {
      valueBuild: { buildId: 900n, computedAt: NOW },
      byAuction: new Map(shop.cell === undefined ? [] : auctions.map((id) =>
        [id, { kind: "value" as const, multipleTenThousandths: shop.cell!, memoryRounds: 412, model: learnedModel }])),
    },
    fallback: {
      kind: "not-applicable", method: "market-position-pick" as never, window: marketPickWindowOf(kstMonth("2026-12")),
      reasons: ["market-rounds-below-minimum"], marketRounds: 3,
    },
  };
}

export function accountOf(shops: readonly Shop[], auctions: readonly bigint[], options: { readonly roundsUnread?: boolean } = {}): WorkspaceLearnedPick {
  const linked = shops.filter((shop) => shop.firm !== null);
  return {
    businesses: shops.map((shop, index) => ({
      registeredBusinessId: shop.id, supplierPartyId: shop.firm, order: index + 1, businessNumber: numberOf(shop),
    })),
    firms: new Map(linked.map((shop) => [shop.firm!, decisionOf(shop, auctions)])),
    rounds: options.roundsUnread === true ? null : new Map(linked.map((shop) => [shop.firm!, shop.cell === undefined ? market.slice(0, 3) : market])),
  };
}

export function rowOf(auctionAttemptId: bigint, baseAmount = "1000000", floorRate = NINETY): AccountValueAuction {
  const auction = { auctionAttemptId, baseAmount: won(baseAmount), floorRate };
  return {
    auction,
    access: { kind: "granted" },
    rule: positionBids({ ...auction, participation: { bidCount: 12, observedAt: NOW }, deadlineAt: NOW.add({ hours: 5 }) }),
  };
}

const numberOf = (shop: Shop) => shop.number ?? `90000000${shop.id}`;

/** 계정이 여럿이어도 저장소는 하나다. 사업장 번호는 계정끼리 겹치지 않게 짓는다. */
export const storeOf = (shops: readonly Shop[]) => new MemoryValueSplitStore(new Map(shops.map((shop) => [shop.id, numberOf(shop)])));

export const amountOf = (value: AccountValueRecord) => value.kind === "value" ? value.position.amount.amount : value.kind;
