/**
 * @module 책임: 심화 분석 — 요청자 워크스페이스의 등록 사업장 하나를 기준으로 참가제한지역 하나·하한율 하나의 개찰 공고를 장부 줄로
 * 만들고 그 지역 업체마다 결과를 세는 use case — 를 소유한다(#313).
 *
 * 공고 줄은 공고 장부의 줄 규칙(`auction-ledger-row`)을 그대로 쓴다. 지역 화면이 결과를 따로 판정하면 같은 공고가 학교·공고 상세와
 * 다른 값이 된다.
 */
import { Temporal, type BidRate, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { KST_TIME_ZONE, kstMonthFirstDayText, kstMonthSpan, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import {
  narrowToWinners,
  participantsOf,
  readAreaExplore,
  sidoRankOf,
  winnerPartyOf,
  type AreaAnalysisExploreRecord,
  type ExploreReads,
} from "./area-analysis-explore";
import type { AreaAnalysisFactRecord, AreaAnalysisReader, EligibilityAreaRecord, SubmittedAreaRecord } from "./area-analysis-reader";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import { AUCTION_LEDGER_CALCULATION_VERSION, ledgerRow, type AuctionLedgerRowRecord } from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";
import { AuctionLedgerWindowInvalid, MAX_AUCTION_LEDGER_MONTHS } from "./get-auction-ledger";

/** 업체 표에 싣는 업체 수다. 계약의 `maxAreaAnalysisFirms`와 같다. */
export const AREA_ANALYSIS_FIRM_LIMIT = 20;

export type AreaAnalysisRowRecord = Omit<AuctionLedgerRowRecord, "eatbid">;

/** 결과 화면의 상태 다섯과 같은 칸이다. */
export type AreaFirmState = "won" | "above" | "below" | "failed" | "unknown";

export interface AreaAnalysisFirmRecord {
  readonly supplierPartyId: bigint;
  readonly label: string | null;
  readonly mine: boolean;
  readonly submitted: number;
  readonly counts: Readonly<Record<AreaFirmState, number>>;
}

export interface AreaAnalysisRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly window: { readonly fromMonth: KstMonth; readonly throughMonth: KstMonth };
  readonly floorRate: BidRate;
  readonly roundSummaryBuildId: bigint | null;
  readonly business: { readonly registeredBusinessId: bigint; readonly linked: boolean };
  readonly area: { readonly value: EligibilityAreaRecord; readonly chosenBy: "request" | "most-submitted" } | null;
  readonly rows: readonly AreaAnalysisRowRecord[];
  readonly firms: readonly AreaAnalysisFirmRecord[];
  /** 이 사업장이 창 안에 넣은 지역들이다(넣은 수 많은 순). 고르개가 이것만 보인다. */
  readonly submittedAreas: readonly Pick<SubmittedAreaRecord, "area" | "submitted">[];
  /** `include=explore`로 부를 때만 있다. */
  readonly explore?: AreaAnalysisExploreRecord;
}

/** 고르개에 싣는 지역 수의 상한이다. 계약의 `maxAreaAnalysisSubmittedAreas`와 같다. */
export const AREA_ANALYSIS_SUBMITTED_AREA_LIMIT = 50;

/** 요청한 id가 참가제한지역 체계의 코드가 아니다. 다른 체계의 코드를 지역으로 읽지 않는다(AGENTS 6). */
export class EligibilityAreaNotFound extends Error {
  constructor(readonly eligibilityAreaId: bigint) {
    super(`Eligibility area ${eligibilityAreaId} was not found`);
    this.name = "EligibilityAreaNotFound";
  }
}

export type AreaAnalysisFailure =
  | ProcurementDependencyUnavailable
  | RegisteredBusinessNotFound
  | RegisteredBusinessForbidden
  | EligibilityAreaNotFound
  | AuctionLedgerWindowInvalid;

export interface AreaAnalysisInput {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  readonly fromMonth: KstMonth;
  readonly throughMonth: KstMonth;
  readonly floorRate: BidRate;
  readonly eligibilityAreaId: bigint | null;
  /** 참이면 둘러보기 재료를 읽고, 줄마다 낙찰 업체를 싣고, 업체 표를 낙찰 업체로 좁힌다(#757). */
  readonly explore: boolean;
}

/**
 * 장부 줄 하나의 업체 결과다. 웹 결과 화면의 `ownStateOf`와 같은 규칙이다 — 업체 표의 칸과 화면이 내 줄에서 센 칸이 어긋나지 않게
 * 한다. 넣지 않은 줄이면 null이다.
 */
export function ownStateOf(row: AreaAnalysisRowRecord): AreaFirmState | null {
  if (row.own === null) return null;
  if (row.outcome.state === "failed") return "failed";
  if (row.outcome.state === "undetermined") return "unknown";
  if (row.own.won) return "won";
  if (row.own.belowFloor === true) return "below";
  // 하한율을 몰라 하한 위·아래를 모르는데 낙찰은 아니면 어느 칸에도 단정하지 않는다(AGENTS 3).
  return row.own.belowFloor === false ? "above" : "unknown";
}

function monthStart(month: KstMonth): Temporal.Instant {
  return Temporal.PlainDate.from(kstMonthFirstDayText(month)).toZonedDateTime(KST_TIME_ZONE).toInstant();
}

function earlier(left: Temporal.Instant, right: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(left, right) <= 0 ? left : right;
}

function isFailure(cause: unknown): cause is Exclude<AreaAnalysisFailure, ProcurementDependencyUnavailable> {
  return cause instanceof RegisteredBusinessNotFound || cause instanceof RegisteredBusinessForbidden
    || cause instanceof EligibilityAreaNotFound || cause instanceof AuctionLedgerWindowInvalid;
}

/** 장부 줄 규칙은 eatbid 값 칸을 받지만 이 화면은 그 칸을 싣지 않는다. 줄을 만든 뒤 떼어 낸다. */
function rowOf(fact: AuctionLedgerFactRecord, registeredBusinessId: bigint): AreaAnalysisRowRecord {
  const { eatbid: _eatbid, ...row } = ledgerRow(fact, registeredBusinessId, { state: "none", reason: "not-computed" });
  return row;
}

/**
 * 회차 하나의 명단 업체 줄에서 이 사업장 기준 사실을 만든다. 회차 칸은 어느 줄이나 같고, 내 칸은 내 업체 줄에서 가져온다. 내가 넣지
 * 않은 회차는 내 칸이 0이라 장부 줄의 `own`이 null이 된다.
 */
function mineOf(facts: readonly AreaAnalysisFactRecord[], supplierPartyId: bigint | null, withWinner: boolean): AuctionLedgerFactRecord {
  const base = facts[0]!;
  const mine = supplierPartyId === null ? undefined : facts.find((fact) => fact.supplierPartyId === supplierPartyId);
  return {
    ...base,
    // 원본 업체로 이어지지 않은 사업장은 업체가 없다. 0은 어떤 업체 id와도 같지 않아 낙찰 결정과 맞물리지 않는다.
    supplierPartyId: supplierPartyId ?? BigInt(0),
    ownBidCount: mine?.ownBidCount ?? 0,
    ownLowestRate: mine?.ownLowestRate ?? null,
    ownLowestAmount: mine?.ownLowestAmount ?? null,
    ownLowestValidRate: mine?.ownLowestValidRate ?? null,
    ...(withWinner ? { winnerParty: winnerPartyOf(facts) } : {}),
  };
}

function firmsOf(
  facts: readonly AreaAnalysisFactRecord[],
  registeredBusinessId: bigint,
  supplierPartyId: bigint | null,
  explore: boolean,
): AreaAnalysisFirmRecord[] {
  const tallies = new Map<bigint, { label: string | null; submitted: number; counts: Record<AreaFirmState, number> }>();
  for (const fact of facts) {
    if (fact.supplierPartyId === null) continue;
    const state = ownStateOf(rowOf({ ...fact, supplierPartyId: fact.supplierPartyId }, registeredBusinessId));
    if (state === null) continue;
    const tally = tallies.get(fact.supplierPartyId) ?? { label: null, submitted: 0, counts: { won: 0, above: 0, below: 0, failed: 0, unknown: 0 } };
    // 사실은 개찰 순이라 나중 관측 이름이 남는다.
    tally.label = fact.supplierLabel ?? tally.label;
    tally.submitted += 1;
    tally.counts[state] += 1;
    tallies.set(fact.supplierPartyId, tally);
  }
  const firms = [...tallies].map(([id, tally]) => ({ supplierPartyId: id, mine: id === supplierPartyId, ...tally }))
    .sort((left, right) => right.submitted - left.submitted || (left.supplierPartyId < right.supplierPartyId ? -1 : 1));
  if (explore) return narrowToWinners(firms, AREA_ANALYSIS_FIRM_LIMIT);
  const top = firms.slice(0, AREA_ANALYSIS_FIRM_LIMIT);
  const mine = firms.find((firm) => firm.mine);
  return mine !== undefined && !top.includes(mine) ? [...top, mine] : top;
}

/**
 * 요청이 지역을 비웠을 때 고를 지역이다. 가장 많이 넣은 시군구 코드이고, 시도 `전체` 코드는 시군구가 하나도 없을 때만 고른다 — `전체`는
 * 거의 모든 공고에 함께 붙어 고르면 지역이 아니라 시도가 된다. 목록이 넣은 수 순이라 처음 만나는 것이 가장 많이 넣은 것이다.
 */
function defaultArea(areas: readonly SubmittedAreaRecord[]): EligibilityAreaRecord | null {
  return (areas.find((area) => !area.sidoWide) ?? areas[0])?.area ?? null;
}

interface SnapshotRead {
  readonly linked: boolean;
  readonly supplierPartyId: bigint | null;
  readonly roundSummaryBuildId: bigint | null;
  readonly area: AreaAnalysisRecord["area"];
  readonly submittedAreas: readonly SubmittedAreaRecord[];
  readonly facts: readonly AreaAnalysisFactRecord[];
  readonly explore: ExploreReads | null;
}

export class GetAreaAnalysis {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly ledger: Pick<AuctionLedgerReader, "roundSummaryBasis">,
    private readonly reader: AreaAnalysisReader,
    private readonly clock: Clock,
  ) {}

  execute(input: AreaAnalysisInput): Effect.Effect<AreaAnalysisRecord, AreaAnalysisFailure> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => isFailure(cause) ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: AreaAnalysisInput): Promise<AreaAnalysisRecord> {
    const span = kstMonthSpan(input.fromMonth, input.throughMonth);
    if (span < 1 || span > MAX_AUCTION_LEDGER_MONTHS) throw new AuctionLedgerWindowInvalid(input.fromMonth, input.throughMonth);
    // 요청당 한 번 읽는다. 창의 끝과 "이미 개찰한 회차" 판정이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const range = {
      openedFrom: monthStart(input.fromMonth),
      openedBefore: earlier(monthStart(shiftKstMonth(input.throughMonth, 1)), asOf),
    };
    const read = await this.snapshot.run((handle) => this.readSnapshot(handle, input, range, asOf));
    const byRound = new Map<bigint, AreaAnalysisFactRecord[]>();
    for (const fact of read.facts) byRound.set(fact.auctionAttemptId, [...byRound.get(fact.auctionAttemptId) ?? [], fact]);
    const rows = [...byRound.values()].map((facts) => rowOf(mineOf(facts, read.supplierPartyId, input.explore), input.registeredBusinessId));
    return {
      asOf,
      calculationVersion: AUCTION_LEDGER_CALCULATION_VERSION,
      window: { fromMonth: input.fromMonth, throughMonth: input.throughMonth },
      floorRate: input.floorRate,
      roundSummaryBuildId: read.roundSummaryBuildId,
      business: { registeredBusinessId: input.registeredBusinessId, linked: read.linked },
      area: read.area,
      rows,
      firms: firmsOf(read.facts, input.registeredBusinessId, read.supplierPartyId, input.explore),
      submittedAreas: read.submittedAreas.map(({ area, submitted }) => ({ area, submitted })),
      ...(read.explore === null ? {} : {
        explore: {
          sidoRank: read.area === null ? null : sidoRankOf(read.area.value.codeValueId, read.explore.sidoCounts),
          participants: participantsOf(byRound),
          mostSubmitted: read.explore.mostSubmitted === null ? null : {
            value: read.explore.mostSubmitted.value,
            auctionCount: read.explore.mostSubmitted.rounds,
            participants: read.explore.mostSubmitted.participants,
          },
          openAuctions: read.explore.openAuctions,
        },
      }),
    };
  }

  private async readSnapshot(
    handle: TransactionHandle,
    input: AreaAnalysisInput,
    range: { readonly openedFrom: Temporal.Instant; readonly openedBefore: Temporal.Instant },
    asOf: Temporal.Instant,
  ): Promise<SnapshotRead> {
    // 소유 판정을 사실 조회보다 먼저 한다. 남의 사업장 id로 물었을 때 그 업체의 공고 유무가 응답으로 새지 않는다.
    const lookup = await this.businesses.find(handle, { workspaceId: input.workspaceId, registeredBusinessId: input.registeredBusinessId });
    if (lookup.kind === "not-found") throw new RegisteredBusinessNotFound();
    if (lookup.kind === "forbidden") throw new RegisteredBusinessForbidden();
    const supplierPartyId = lookup.kind === "found" && lookup.business.supplier.kind === "linked" ? lookup.business.supplier.supplierPartyId : null;
    const linked = supplierPartyId !== null;
    const requested = input.eligibilityAreaId === null ? null : await this.reader.findArea(handle, input.eligibilityAreaId);
    if (input.eligibilityAreaId !== null && requested === null) throw new EligibilityAreaNotFound(input.eligibilityAreaId);
    const roundSummaryBuildId = (await this.ledger.roundSummaryBasis(handle))?.buildId ?? null;
    if (roundSummaryBuildId === null) {
      return { linked, supplierPartyId, roundSummaryBuildId, area: null, submittedAreas: [], facts: [], explore: null };
    }
    const submittedAreas = supplierPartyId === null ? [] : await this.reader.submittedAreas(handle, {
      ...range,
      supplierPartyId,
      floorRate: input.floorRate,
      limit: AREA_ANALYSIS_SUBMITTED_AREA_LIMIT,
    });
    const fallback = defaultArea(submittedAreas);
    const area = requested !== null
      ? { value: requested, chosenBy: "request" as const }
      : fallback === null ? null : { value: fallback, chosenBy: "most-submitted" as const };
    if (area === null) return { linked, supplierPartyId, roundSummaryBuildId, area, submittedAreas, facts: [], explore: null };
    const facts = await this.reader.findFacts(handle, { ...range, eligibilityAreaId: area.value.codeValueId, floorRate: input.floorRate });
    const explore = input.explore
      ? await readAreaExplore(this.reader, handle, { ...range, floorRate: input.floorRate, asOf, area: area.value, mostSubmitted: fallback })
      : null;
    return { linked, supplierPartyId, roundSummaryBuildId, area, submittedAreas, facts, explore };
  }
}
