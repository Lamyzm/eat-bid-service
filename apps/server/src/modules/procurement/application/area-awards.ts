/**
 * @module 책임: 결과 화면 `내 지역 다른 공고` — 고른 사업장들의 참가제한지역을 하나라도 포함한 지난 30일 낙찰 회차 중 계정이 넣지 않은 것 —
 * 을 장부 판정으로 고르고 찾기·쪽 나눔과 사업장 지역의 옛 코드 표시를 붙이는 use case를 소유한다(04-results §4.3, #809).
 *
 * 줄은 mart가 아니라 장부가 쓰는 회차 사실 SQL로 읽는다(ADR 0106 결정 5). 그래서 `total`은 심화 분석의 mart 지역 숫자와 같지 않을 수 있다 —
 * 섞지 않고 이 목록 하나로 센다.
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { KST_TIME_ZONE } from "../domain/kst-month";
import type { AreaAwardRoundRecord, AreaAwardsReader, AreaUseRecord } from "./area-awards-reader";
import type { AuctionLedgerReader } from "./auction-ledger-reader";
import type { CodeReferenceRecord } from "./auction-reader";
import { roundOutcomeOf, type LedgerValue } from "./auction-ledger-row";
import { areaIdsOf } from "./bid-board-scope";
import type { BusinessAreaReader, BusinessAreaRecord, BusinessAreaSource } from "./business-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { businessAreaWindowOf } from "./get-my-bid-board";
import { partiesOf, pickMyLedgerBusinesses, selectMyLedgerBusinesses } from "./my-auction-ledger";

/** 개찰 기준 창의 날 수다(오늘 포함 KST 날짜). 화면 기준 줄 `개찰 기준 지난 30일`과 같다. */
export const AREA_AWARDS_DAYS = 30;
/** 한 쪽의 줄 수다. 공개 계약 `myAreaAwardsPageSize`와 같다. */
export const AREA_AWARDS_PAGE_SIZE = 30;
/**
 * 사업장 지역 코드가 "지금 eaT 공고에 쓰인다"고 볼 최근 공고 기간이다. 광주/전체·전남/전체는 2026-08-03 공고가 마지막이고 그 뒤
 * `전남광주/전체`로 열린다(2026-12-14 운영 관측). 급식 공고는 달마다 열리므로 한 학기(90일) 동안 한 번도 관측되지 않은 코드를 옛 코드로 본다.
 */
export const AREA_IN_USE_DAYS = 90;
/** 줄 판정 규칙의 판이다. 낙찰 판정·낙찰 금액·창·anti-join 가운데 하나라도 바꾸면 올린다(AGENTS 7). */
export const AREA_AWARDS_CALCULATION_VERSION = "area-awards-3";

export interface AreaAwardRowRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly displayBidNo: string | null;
  readonly title: string | null;
  readonly eligibilityAreas: readonly CodeReferenceRecord[];
  readonly winner: { readonly supplierPartyId: bigint; readonly label: string | null } | null;
  readonly participantCount: number;
  readonly awarded: LedgerValue | null;
}

export interface AreaAwardsRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly fromDate: string;
  readonly throughDate: string;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly areaSource: BusinessAreaSource }[];
  readonly areas: readonly AreaUseRecord[];
  readonly total: number;
  readonly rows: readonly AreaAwardRowRecord[];
  readonly nextCursor: bigint | null;
  readonly roundSummaryBuildId: bigint | null;
}

/** `cursor`의 줄이 목록에 없다. 입력 오류라 400이다. */
export class AreaAwardsCursorNotFound extends Error {
  constructor(readonly auctionAttemptId: bigint) {
    super(`Area awards cursor ${auctionAttemptId} is not in the list`);
    this.name = "AreaAwardsCursorNotFound";
  }
}

export type AreaAwardsFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden | AreaAwardsCursorNotFound;

export interface AreaAwardsQuery {
  readonly businessIds: readonly bigint[] | null;
  readonly searchText: string | null;
  readonly cursor: bigint | null;
}

function isFailure(cause: unknown): cause is RegisteredBusinessForbidden | AreaAwardsCursorNotFound {
  return cause instanceof RegisteredBusinessForbidden || cause instanceof AreaAwardsCursorNotFound;
}

export class ListMyAreaAwards {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly businessAreas: BusinessAreaReader,
    private readonly ledger: AuctionLedgerReader,
    private readonly reader: AreaAwardsReader,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly query: AreaAwardsQuery }): Effect.Effect<AreaAwardsRecord, AreaAwardsFailure> {
    return Effect.tryPromise({
      try: () => this.read(input.workspaceId, input.query),
      catch: (cause) => isFailure(cause) ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(workspaceId: bigint, query: AreaAwardsQuery): Promise<AreaAwardsRecord> {
    // 요청당 한 번 읽는다. 창의 끝·사용 여부 기준·사업장 지역 창이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const today = asOf.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate();
    const from = today.subtract({ days: AREA_AWARDS_DAYS - 1 });
    // 사업장 지역은 넣을 공고와 같은 규칙(지난 12달 투찰 지역, 없으면 운영자가 정한 지역)이다. 등록 목록도 함께 읽어 소유를 확인한다.
    const areaRecords = await this.businessAreas.read(workspaceId, businessAreaWindowOf(asOf));
    const read = await this.snapshot.run(async (handle) => {
      // 소유 판정을 사실 조회보다 먼저 한다. 남의 사업장이면 읽기 전에 403이다.
      const all = await selectMyLedgerBusinesses(this.businesses, handle, workspaceId, null);
      const selected = pickMyLedgerBusinesses(all, query.businessIds);
      const chosen = selectedAreas(areaRecords, selected.map((business) => business.registeredBusinessId));
      const areaIds = areaIdsOf(chosen);
      const roundSummaryBuildId = (await this.ledger.roundSummaryBasis(handle))?.buildId ?? null;
      const areas = await this.reader.findAreaUse(handle, {
        areaIds,
        usedSince: today.subtract({ days: AREA_IN_USE_DAYS }).toZonedDateTime(KST_TIME_ZONE).toInstant(),
      });
      const roundQuery = {
        openedFrom: from.toZonedDateTime(KST_TIME_ZONE).toInstant(),
        openedBefore: asOf,
        areaIds,
        // "내가 넣은 공고"는 고른 사업장이 아니라 계정 전체다 — 다른 사업장으로 넣은 공고를 "다른 공고"로 보이지 않는다.
        supplierPartyIds: partiesOf(all),
        registeredBusinessIds: all.map((business) => business.registeredBusinessId),
      };
      const rounds = roundSummaryBuildId === null ? [] : await this.reader.findRounds(handle, roundQuery);
      const awarded = rounds.flatMap((round) => awardRowOf(round) ?? []).filter((row) => matchesSearch(row, query.searchText));
      const page = pageOf(awarded, query.cursor);
      const pageIds = page.rows.map((row) => row.auctionAttemptId);
      const roundAreas = await this.reader.findRoundAreas(handle, pageIds);
      const winners = await this.reader.findRoundWinners(handle, { ...roundQuery, auctionAttemptIds: pageIds });
      return {
        chosen,
        areas,
        total: awarded.length,
        rows: page.rows.map((row) => ({
          ...row,
          eligibilityAreas: roundAreas.get(row.auctionAttemptId) ?? [],
          // 낙찰 회차라 후보가 곧 낙찰 업체다. 후보가 없으면(같은 값 둘 이상) 가릴 수 없다.
          winner: winners.get(row.auctionAttemptId)?.winner ?? null,
          participantCount: winners.get(row.auctionAttemptId)?.participantCount ?? 0,
        })),
        nextCursor: page.nextCursor,
        roundSummaryBuildId,
      };
    });
    return {
      asOf,
      calculationVersion: AREA_AWARDS_CALCULATION_VERSION,
      fromDate: from.toString(),
      throughDate: today.toString(),
      businesses: read.chosen.map((business) => ({ registeredBusinessId: business.registeredBusinessId, areaSource: business.source })),
      areas: read.areas,
      total: read.total,
      rows: read.rows,
      nextCursor: read.nextCursor,
      roundSummaryBuildId: read.roundSummaryBuildId,
    };
  }
}

function selectedAreas(records: readonly BusinessAreaRecord[], businessIds: readonly bigint[]): readonly BusinessAreaRecord[] {
  return records.filter((record) => businessIds.includes(record.registeredBusinessId));
}

/**
 * 장부와 같은 판정(`roundOutcomeOf`)이 낙찰로 본 회차만 줄이 된다. 낙찰 값은 기초금액 대비 %다. 낙찰 업체와 참여 수는 보이는 쪽에서만
 * 붙인다.
 */
function awardRowOf(record: AreaAwardRoundRecord): Omit<AreaAwardRowRecord, "eligibilityAreas" | "winner" | "participantCount"> | null {
  const { round } = record;
  const outcome = roundOutcomeOf(round);
  if (outcome.state !== "awarded") return null;
  return {
    auctionAttemptId: round.auctionAttemptId,
    openedAt: round.openedAt,
    organizationId: round.organizationId,
    organizationLabel: round.organizationLabel,
    displayBidNo: round.displayBidNo,
    title: round.title,
    awarded: outcome.winning,
  };
}

/** 학교·기관 이름, 공고 제목, 공고번호 안의 부분일치다. 대소문자를 가리지 않는다. */
function matchesSearch(row: Pick<AreaAwardRowRecord, "organizationLabel" | "title" | "displayBidNo">, searchText: string | null): boolean {
  if (searchText === null) return true;
  const needle = searchText.toLocaleLowerCase("ko-KR");
  return [row.organizationLabel, row.title, row.displayBidNo].some((text) => text !== null && text.toLocaleLowerCase("ko-KR").includes(needle));
}

/** reader가 개찰 늦은 순(같으면 공고 id 큰 순)으로 준다. 쪽 키는 앞 쪽 마지막 줄의 공고 id다. */
function pageOf<Row extends { readonly auctionAttemptId: bigint }>(rows: readonly Row[], cursor: bigint | null): {
  readonly rows: readonly Row[];
  readonly nextCursor: bigint | null;
} {
  let start = 0;
  if (cursor !== null) {
    const at = rows.findIndex((row) => row.auctionAttemptId === cursor);
    // 키의 줄이 사라졌으면 빈 쪽으로 위장하지 않는다.
    if (at < 0) throw new AreaAwardsCursorNotFound(cursor);
    start = at + 1;
  }
  const page = rows.slice(start, start + AREA_AWARDS_PAGE_SIZE);
  const more = start + AREA_AWARDS_PAGE_SIZE < rows.length;
  return { rows: page, nextCursor: more ? page.at(-1)?.auctionAttemptId ?? null : null };
}
