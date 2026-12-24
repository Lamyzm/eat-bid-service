/**
 * @module 책임: 기준 사업장 하나가 고른 공고마다 지금 방식으로 다시 계산한 eatbid 값(공고 상세 명단의 eatbid 줄)을 싣는 공개 응답과 그 근거를
 * 소유한다(ADR 0129 결정 3).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { auctionLedgerReplaySchema } from "./auction-ledger.response";

/** 한 번에 물을 수 있는 공고 수다. 상세의 이번 회차와 분석판 지난 회차 점을 한 번에 물어도 넘지 않게 넉넉히 둔다. */
export const maxMyAuctionReplayValueAuctions = 100;

/**
 * 공고 하나의 다시 계산한 값이다. 값 칸은 장부 줄의 `replay`와 같은 schema다 — 같은 공고·같은 사업장이면 장부(`include=replay`)와 상세가
 * 같은 값을 보여야 하므로 꼴을 따로 만들지 않는다. 회차 요약에 없거나 격리된 공고, 원본 업체로 이어지지 않은 사업장은 `not-computed`다.
 */
export const myAuctionReplayValueSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  replay: auctionLedgerReplaySchema,
}).meta({ id: "MyAuctionReplayValue" });

/**
 * 기준 사업장의 공고별 다시 계산한 값이다. `values`는 물은 공고 순서(겹친 id는 한 번)다. 계정마다 다른 값이라 공유 캐시인 회차 명단 응답에 싣지
 * 않고 이 응답으로만 낸다(ADR 0129 결정 3).
 *
 * 근거(AGENTS 7): 산출 시각, 장부 계산 판, 하한율·기초금액을 읽은 회차 요약의 활성 build(그 뒤에 수집한 공고는 업무 사실에서 읽는다, ADR 0139),
 * 값을 읽은 재생 성적 활성 build. `replayBuild`가 null이면
 * 성적 build가 아직 없거나, 사업장이 원본 업체로 이어지지 않았거나, 다시 계산할 공고(하한 90% 개찰 회차)가 없어 성적을 읽지 않았다는
 * 뜻이다. 그때 모든 값은 `not-offered`나 `not-computed`다.
 */
export const myAuctionReplayValuesV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(32),
  businessId: positiveBigintTextSchema,
  basis: z.strictObject({
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
  }),
  values: z.array(myAuctionReplayValueSchema).max(maxMyAuctionReplayValueAuctions),
}).meta({ id: "MyAuctionReplayValuesV1Response" });

export type MyAuctionReplayValueWire = z.output<typeof myAuctionReplayValueSchema>;
export type MyAuctionReplayValuesV1Response = z.output<typeof myAuctionReplayValuesV1ResponseSchema>;
