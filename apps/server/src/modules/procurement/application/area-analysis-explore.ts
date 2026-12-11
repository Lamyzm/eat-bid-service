/**
 * @module 책임: 지역 둘러보기(#757, `include=explore`)의 읽기와 셈 — 같은 스냅샷에서 시도 회차 수·견주기 지역 참여 수·마감 전 공고를
 * 더 읽고, 이미 읽은 지역 명단 사실에서 참여 수 가운데 값·회차마다 낙찰 업체를
 * 고르고, 같은 시도 시군구 회차 수에서 순위를 매기고, 업체 표를 낙찰 업체로 좁히는 규칙 — 을 소유한다.
 *
 * 줄과 같은 사실에서 센다. 가운데 값이나 낙찰 업체를 SQL로 따로 세면 같은 지역 화면의 줄·업체 표와 다른 판정이 될 수 있다.
 */
import type { BidRate, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type {
  AreaAnalysisFactRecord,
  AreaAnalysisReader,
  AreaOpenAuctionRecord,
  EligibilityAreaRecord,
  SidoAreaCountRecord,
} from "./area-analysis-reader";
import type { AuctionLedgerFactRecord } from "./auction-ledger-reader";
import { sameRate } from "./auction-ledger-row";

/** 가운데 값과 그것을 센 회차 수다. SQL 쪽(`areaParticipationQuery`)과 같은 규칙이다. */
export interface ParticipantsRecord {
  readonly median: number | null;
  readonly rosterRounds: number;
}

export interface SidoRankRecord {
  readonly areaCount: number;
  readonly position: number;
}

/**
 * 아래쪽 가운데 값이다(`percentile_disc(0.5)`와 같다). 짝수 개면 두 가운데 중 작은 쪽이라 늘 실제 회차 하나의 수다 — 평균을 내면 어느
 * 공고에도 없는 수가 된다.
 */
export function lowerMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.ceil(sorted.length / 2) - 1]!;
}

/**
 * 회차마다 명단 업체 수(업체 id 하나는 하나)의 가운데 값이다. 명단이 관측되고 한 곳 이상이 넣은 회차만 센다 — 명단을 모르는 회차의
 * 0은 모름이다(AGENTS 3).
 */
export function participantsOf(byRound: ReadonlyMap<bigint, readonly AreaAnalysisFactRecord[]>): ParticipantsRecord {
  const counts: number[] = [];
  for (const facts of byRound.values()) {
    if (!facts[0]!.rosterObserved) continue;
    const suppliers = new Set(facts.flatMap((fact) => fact.supplierPartyId === null ? [] : [fact.supplierPartyId])).size;
    if (suppliers > 0) counts.push(suppliers);
  }
  return { median: lowerMedian(counts), rosterRounds: counts.length };
}

/**
 * 같은 시도 시군구 가운데 이 지역의 공고 수 순위다. 같은 수는 같은 순위(앞선 지역 수 + 1)이고, 공고가 있는 시군구만 센다. 지금 지역이
 * 목록에 없으면(시도 전체 코드이거나 0건) 순위를 매기지 않는다.
 */
export function sidoRankOf(areaId: bigint, counts: readonly SidoAreaCountRecord[]): SidoRankRecord | null {
  const present = counts.filter((area) => area.rounds > 0);
  const own = present.find((area) => area.codeValueId === areaId);
  if (own === undefined) return null;
  return { areaCount: present.length, position: present.filter((area) => area.rounds > own.rounds).length + 1 };
}

/**
 * 시도 묶음은 코드 앞 두 자리다. 이 체계의 소스 형식 사실(`앞 두 자리 + 000`이 시도 전체)이라 SQL의 `sido_wide`와 같은 규칙이고,
 * 행정 시도 코드와 같다고 보지 않는다(AGENTS 6). 다섯 자리 숫자가 아니면 시도를 모른다.
 */
export function sidoPrefixOf(code: string): { readonly prefix: string; readonly sidoWide: boolean } | null {
  if (!/^\d{5}$/.test(code)) return null;
  return { prefix: code.slice(0, 2), sidoWide: code.endsWith("000") };
}

/**
 * 회차 하나의 낙찰 업체 후보다. 장부의 `winnerLateral`과 같은 길이다 — 관측된 낙찰 결정의 업체가 먼저, 없으면 하한 위 최저를 낸 업체
 * 하나이고 그 값을 둘 이상이 냈으면 null이다(eaT 추첨을 관측하지 못한다). 결과가 낙찰일 때만 싣는 것은 장부 줄 규칙이 한다.
 */
export function winnerPartyOf(facts: readonly AreaAnalysisFactRecord[]): NonNullable<AuctionLedgerFactRecord["winnerParty"]> | null {
  const base = facts[0]!;
  const labelOf = (supplierPartyId: bigint) => facts.find((fact) => fact.supplierPartyId === supplierPartyId)?.supplierLabel ?? null;
  if (base.awardDecision !== null) {
    return { supplierPartyId: base.awardDecision.supplierPartyId, label: labelOf(base.awardDecision.supplierPartyId) };
  }
  if (base.lowestValidRate === null) return null;
  const lowest = base.lowestValidRate;
  const lowestIds = new Set(facts.flatMap((fact) =>
    fact.supplierPartyId !== null && fact.ownLowestValidRate !== null && sameRate(fact.ownLowestValidRate, lowest)
      ? [fact.supplierPartyId]
      : []));
  if (lowestIds.size !== 1) return null;
  const [supplierPartyId] = lowestIds;
  return { supplierPartyId: supplierPartyId!, label: labelOf(supplierPartyId!) };
}

/**
 * 둘러보기의 업체 표다. 이 창에 낙찰 1건 이상인 업체만 낙찰 수 순(같으면 넣은 공고 수, 업체 id 순)으로 싣고, 이 사업장 줄은 낙찰이
 * 0건이어도 맨 앞이다(PDR-0027 결정 3, 기획 §7.1). 투찰만 한 업체 이름을 줄로 늘어놓지 않는다.
 */
export function narrowToWinners<Firm extends {
  readonly supplierPartyId: bigint;
  readonly mine: boolean;
  readonly submitted: number;
  readonly counts: { readonly won: number };
}>(firms: readonly Firm[], limit: number): Firm[] {
  const mine = firms.find((firm) => firm.mine);
  const winners = firms.filter((firm) => !firm.mine && firm.counts.won > 0)
    .sort((left, right) => right.counts.won - left.counts.won || right.submitted - left.submitted
      || (left.supplierPartyId < right.supplierPartyId ? -1 : 1))
    .slice(0, limit);
  return mine === undefined ? winners : [mine, ...winners];
}

/** 마감 전 공고 표에 싣는 공고 수다. 계약의 `maxAreaAnalysisOpenAuctions`와 같다. */
export const AREA_ANALYSIS_OPEN_AUCTION_LIMIT = 50;

/** 지역 둘러보기(`include=explore`) 재료다. 수는 분석과 같은 창·하한율·회차 고르기로 센다. */
export interface AreaAnalysisExploreRecord {
  readonly sidoRank: SidoRankRecord | null;
  readonly participants: ParticipantsRecord;
  readonly mostSubmitted: {
    readonly value: EligibilityAreaRecord;
    readonly auctionCount: number;
    readonly participants: ParticipantsRecord;
  } | null;
  readonly openAuctions: { readonly totalCount: number; readonly rows: readonly AreaOpenAuctionRecord[] };
}

/** 둘러보기가 같은 스냅샷에서 더 읽은 것이다. 셈은 스냅샷 밖에서 한다. */
export interface ExploreReads {
  readonly sidoCounts: readonly SidoAreaCountRecord[];
  readonly mostSubmitted: {
    readonly value: EligibilityAreaRecord;
    readonly rounds: number;
    readonly participants: ParticipantsRecord;
  } | null;
  readonly openAuctions: AreaAnalysisExploreRecord["openAuctions"];
}

/**
 * 같은 스냅샷에서 순위의 시도 회차 수, 견주기 지역의 참여 수, 마감 전 공고를 읽는다. 견주기 지역은 기본 지역 고르기와 같은 규칙(가장 많이
 * 넣은 시군구)이고 지금 지역과 같으면 읽지 않는다 — 같은 숫자를 두 번 싣지 않는다(기획 §7.1).
 */
export async function readAreaExplore(reader: AreaAnalysisReader, handle: TransactionHandle, input: {
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
  readonly floorRate: BidRate;
  readonly asOf: Temporal.Instant;
  readonly area: EligibilityAreaRecord;
  readonly mostSubmitted: EligibilityAreaRecord | null;
}): Promise<ExploreReads> {
  const window = { openedFrom: input.openedFrom, openedBefore: input.openedBefore };
  const sido = sidoPrefixOf(input.area.code);
  const sidoCounts = sido === null || sido.sidoWide
    ? []
    : await reader.sidoAreaCounts(handle, { ...window, sidoPrefix: sido.prefix, floorRate: input.floorRate });
  const other = input.mostSubmitted !== null && input.mostSubmitted.codeValueId !== input.area.codeValueId ? input.mostSubmitted : null;
  const participation = other === null
    ? null
    : await reader.participation(handle, { ...window, eligibilityAreaId: other.codeValueId, floorRate: input.floorRate });
  const openAuctions = await reader.openAuctions(handle, {
    eligibilityAreaId: input.area.codeValueId,
    floorRate: input.floorRate,
    asOf: input.asOf,
    limit: AREA_ANALYSIS_OPEN_AUCTION_LIMIT,
  });
  return {
    sidoCounts,
    mostSubmitted: other === null || participation === null ? null : {
      value: other,
      rounds: participation.rounds,
      participants: { median: participation.medianParticipants, rosterRounds: participation.rosterRounds },
    },
    openAuctions,
  };
}
