/**
 * @module 책임: 머리 검색 한 번 — 검색어를 공고번호와 이름으로 가르고, 기관·참가제한지역 이름을 거르고 순서를 정하고, 묶음마다 줄 수를
 * 자르는 규칙 — 을 소유한다(#321, PDR-0028 결정 1·2).
 */
import {
  maxDirectoryKindRows,
  maxDirectoryOpenAuctionsPerOrganization,
  maxDirectoryPaletteRows,
  type DirectoryKind,
} from "@eatbid/contracts";
import { bidRate, canonicalDecimal, Temporal, type BidRate, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { CodeReferenceRecord } from "./auction-reader";
import type {
  BidNumberLookup,
  DirectoryAuctionRecord,
  DirectoryOpenAuctionRecord,
  DirectoryReader,
} from "./directory-reader";
import type { EligibilityAreaReader } from "./eligibility-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { kstMonthOf, kstMonthStart, shiftKstMonth, type KstMonth } from "../domain/kst-month";

/**
 * 지역 수를 세는 하한율이다. 지역 분석 화면이 하한율을 고르지 않고 이 하나만 보므로(web `FLOOR_RATE`, 기획 §7.1), 검색 줄의 수와 누른
 * 뒤 머리의 수가 같으려면 같은 하한율로 센다.
 */
const AREA_COUNT_FLOOR_RATE: BidRate = bidRate(canonicalDecimal("90.000", 3));
/** 지역 분석 기본 기간과 같은 닫힌 12달이다. 이번 달은 넣지 않는다 — 넣으면 같은 발행 안에서도 수가 시각마다 바뀐다. */
const AREA_COUNT_MONTHS = 12;

/** 끝자리 차수까지 붙인 eaT 공고번호다(`eatBidNumberTextSchema`와 같은 꼴). */
const EXACT_BID_NUMBER = /^E[0-9]{6}-[0-9]{6}-[0-9]{1,3}$/;
/** 차수 없이 앞부분만 붙인 번호다. 끝의 하이픈 하나는 지운다. */
const PREFIX_BID_NUMBER = /^(E[0-9]{6}-[0-9]{6})-?$/;

export interface SearchDirectoryInput {
  readonly q: string;
  readonly kind: DirectoryKind | null;
}

export interface DirectoryOrganizationResult {
  readonly organizationId: bigint;
  readonly label: string;
  readonly openAuctionCount: number;
  readonly openAuctions: readonly DirectoryOpenAuctionRecord[];
}

export interface DirectoryAreaResult {
  readonly area: CodeReferenceRecord;
  readonly auctionCount: number;
}

export interface DirectoryAreaGroupResult {
  readonly totalCount: number;
  readonly window: { readonly fromMonth: KstMonth; readonly throughMonth: KstMonth };
  readonly floorRate: BidRate;
  readonly roundSummaryBuildId: bigint | null;
  readonly rows: readonly DirectoryAreaResult[];
}

export interface SearchDirectoryResult {
  readonly q: string;
  readonly kind: DirectoryKind | null;
  readonly asOf: Temporal.Instant;
  readonly organizations: { readonly totalCount: number; readonly rows: readonly DirectoryOrganizationResult[] } | null;
  readonly areas: DirectoryAreaGroupResult | null;
  readonly auctions: { readonly totalCount: number; readonly rows: readonly DirectoryAuctionRecord[] } | null;
}

/** 공백과 `/`를 걷고 소문자로 맞춘다. `경남 김해`가 라벨 `경남/김해시`에, `김해 중앙초`가 `김해중앙초등학교`에 닿게 한다. */
export function directoryNeedle(text: string): string {
  return text.replace(/[\s/]+/gu, "").toLowerCase();
}

/** 검색어가 공고번호 꼴이면 찾기 방법을, 아니면 null을 낸다. 비슷한 글자를 고쳐 맞추지 않는다 — 소문자 `e`만 받아 준다. */
export function bidNumberLookupOf(q: string): BidNumberLookup | null {
  const text = q.startsWith("e") ? `E${q.slice(1)}` : q;
  if (EXACT_BID_NUMBER.test(text)) return { kind: "exact", displayBidNo: text };
  const prefix = PREFIX_BID_NUMBER.exec(text);
  return prefix === null ? null : { kind: "prefix", displayBidNoPrefix: prefix[1]! };
}

/** 이름이 검색어와 똑같으면 0, 검색어로 시작하면 1, 가운데 들어 있으면 2다. 사장님이 학교 이름을 끝까지 쳤으면 그 학교가 맨 위에 와야 한다. */
function matchRank(label: string, needle: string): number {
  if (label === needle) return 0;
  return label.startsWith(needle) ? 1 : 2;
}

function byLabelThenId(left: { label: string; id: bigint }, right: { label: string; id: bigint }): number {
  const byLabel = left.label.localeCompare(right.label, "ko");
  if (byLabel !== 0) return byLabel;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

/** 마감이 이른 것부터, 마감을 관측하지 못한 줄은 맨 뒤다(오늘 목록과 같은 순서). */
function byClosing(left: DirectoryOpenAuctionRecord, right: DirectoryOpenAuctionRecord): number {
  if (left.closesAt === null || right.closesAt === null) {
    if (left.closesAt === right.closesAt) return left.auctionAttemptId < right.auctionAttemptId ? -1 : 1;
    return left.closesAt === null ? 1 : -1;
  }
  const byTime = Temporal.Instant.compare(left.closesAt, right.closesAt);
  if (byTime !== 0) return byTime;
  return left.auctionAttemptId < right.auctionAttemptId ? -1 : 1;
}

export class SearchDirectory {
  constructor(
    private readonly reader: DirectoryReader,
    private readonly areas: EligibilityAreaReader,
    private readonly clock: Clock,
  ) {}

  execute(input: SearchDirectoryInput): Effect.Effect<SearchDirectoryResult, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.search(input),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }

  private async search(input: SearchDirectoryInput): Promise<SearchDirectoryResult> {
    // 요청당 한 번 읽는다. 마감 전 판정과 지역 창이 같은 순간을 본다(AGENTS 17).
    const asOf = this.clock.now();
    const q = input.q.trim();
    const wants = (kind: DirectoryKind): boolean => input.kind === null || input.kind === kind;
    const limit = input.kind === null ? maxDirectoryPaletteRows : maxDirectoryKindRows;
    // 공고번호 꼴이면 이름 묶음은 비운다. 번호 글자가 학교 이름에 들어 있을 리 없고, 1만 곳을 거를 까닭도 없다.
    const bidNumber = bidNumberLookupOf(q);
    const needle = bidNumber === null && q.length >= 2 ? directoryNeedle(q) : null;
    const [organizations, areas, auctions] = await Promise.all([
      wants("organization") ? this.organizations(needle, asOf, limit) : null,
      wants("area") ? this.areaGroup(needle, asOf, limit) : null,
      wants("auction") ? this.auctions(bidNumber, limit) : null,
    ]);
    return { q, kind: input.kind, asOf, organizations, areas, auctions };
  }

  private async organizations(
    needle: string | null,
    asOf: Temporal.Instant,
    limit: number,
  ): Promise<NonNullable<SearchDirectoryResult["organizations"]>> {
    if (needle === null || needle.length === 0) return { totalCount: 0, rows: [] };
    const [names, open] = await Promise.all([this.reader.organizationNames(), this.reader.openAuctions(asOf)]);
    const openByOrganization = new Map<bigint, DirectoryOpenAuctionRecord[]>();
    for (const auction of open) {
      openByOrganization.set(auction.organizationId, [...openByOrganization.get(auction.organizationId) ?? [], auction]);
    }
    const matched = names
      .map((name) => ({ name, compact: directoryNeedle(name.label) }))
      .filter((candidate) => candidate.compact.includes(needle))
      .map(({ name, compact }) => ({
        name,
        rank: matchRank(compact, needle),
        open: [...openByOrganization.get(name.organizationId) ?? []].sort(byClosing),
      }))
      // 이름이 더 맞는 기관, 그다음 마감 전 공고가 많은 기관이다. 넣을 공고가 있는 학교가 먼저 보여야 공고로 가는 길이 짧다.
      .sort((left, right) => left.rank - right.rank
        || right.open.length - left.open.length
        || byLabelThenId(
          { label: left.name.label, id: left.name.organizationId },
          { label: right.name.label, id: right.name.organizationId },
        ));
    return {
      totalCount: matched.length,
      rows: matched.slice(0, limit).map(({ name, open }) => ({
        organizationId: name.organizationId,
        label: name.label,
        openAuctionCount: open.length,
        openAuctions: open.slice(0, maxDirectoryOpenAuctionsPerOrganization),
      })),
    };
  }

  private async areaGroup(needle: string | null, asOf: Temporal.Instant, limit: number): Promise<DirectoryAreaGroupResult> {
    const currentMonth = kstMonthOf(asOf);
    const window = { fromMonth: shiftKstMonth(currentMonth, -AREA_COUNT_MONTHS), throughMonth: shiftKstMonth(currentMonth, -1) };
    const empty = { totalCount: 0, window, floorRate: AREA_COUNT_FLOOR_RATE, roundSummaryBuildId: null, rows: [] };
    if (needle === null || needle.length === 0) return empty;
    const [catalog, buildId] = await Promise.all([this.areas.listAreas(), this.reader.activeRoundSummaryBuildId()]);
    // 라벨이 관측되지 않은 코드는 이름으로 찾을 수 없다. 코드 문자열로 찾게 하지 않는다 — 사장님은 코드를 모른다.
    const matched = catalog.groups
      .flatMap((group) => [group.all, ...group.parts])
      .filter((area): area is CodeReferenceRecord & { label: string } =>
        area.label !== null && directoryNeedle(area.label).includes(needle));
    if (matched.length === 0) return { ...empty, roundSummaryBuildId: buildId };
    const counts = buildId === null ? new Map<bigint, number>() : await this.reader.areaAuctionCounts({
      roundSummaryBuildId: buildId,
      openedFrom: kstMonthStart(window.fromMonth),
      openedBefore: kstMonthStart(currentMonth),
      floorRate: AREA_COUNT_FLOOR_RATE,
    });
    const rows = matched
      .map((area) => ({ area, auctionCount: counts.get(area.codeValueId) ?? 0 }))
      // 공고가 많은 지역이 먼저다. 같은 이름 꼴(`김해`)로 여러 지역이 걸리면 사장님이 넣는 큰 지역이 위에 온다.
      .sort((left, right) => right.auctionCount - left.auctionCount
        || byLabelThenId(
          { label: left.area.label, id: left.area.codeValueId },
          { label: right.area.label, id: right.area.codeValueId },
        ));
    return { totalCount: rows.length, window, floorRate: AREA_COUNT_FLOOR_RATE, roundSummaryBuildId: buildId, rows: rows.slice(0, limit) };
  }

  private async auctions(
    lookup: BidNumberLookup | null,
    limit: number,
  ): Promise<NonNullable<SearchDirectoryResult["auctions"]>> {
    if (lookup === null) return { totalCount: 0, rows: [] };
    // 한 번호의 회차(차수)는 많아야 몇이다. 상한 하나 더 읽어 넘는지만 안다.
    const rows = await this.reader.auctionsByBidNumber(lookup, maxDirectoryKindRows + 1);
    return { totalCount: rows.length, rows: rows.slice(0, limit) };
  }
}
