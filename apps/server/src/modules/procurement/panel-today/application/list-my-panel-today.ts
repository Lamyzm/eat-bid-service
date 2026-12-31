/**
 * @module 책임: 확장 패널의 `오늘 넣을 공고` — 계정이 최근 1년 동안 넣은 지역·품목에서 KST 오늘 마감할 공고와 넣은 것을 확인한 사업장 — 를 이미 있는 조회
 * 넷(이력 요약·지역 목록·열린 공고 목록·넣은 공고)에서 모으는 use case를 소유한다(#1556).
 */
import { maxPanelTodayNotices, type AuctionItemAtom } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { EligibilityAreaReader } from "../../application/eligibility-area-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { ListOpenAuctions, OpenAuctionCursorInvalid } from "../../application/list-open-auctions";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { OpenAuctionRecord } from "../../application/open-auction-reader";
import { kstDateOf, type KstDate } from "../../domain/kst-day";
import { recentNoticeScope } from "./recent-notice-scope";

/** 처음 거름의 규칙이나 오늘을 정하는 법을 바꾸면 올린다(AGENTS 7). 이력을 세는 규칙의 판은 뒤에 붙인다. */
export const PANEL_TODAY_CALCULATION_VERSION = "panel-today-1";

type AccountFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden;
interface AccountInput {
  readonly workspaceId: bigint;
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: null;
}

/** 다른 기능이 소유한 조회 둘이다. 이 use case가 쓰는 칸만 적고, 잇는 것은 조립 파일이 한다(ADR 0131). */
export interface PanelTodayPorts {
  readonly history: {
    execute(input: AccountInput): Effect.Effect<{
      readonly calculationVersion: string;
      readonly firmRoundLineage: MartBuildLineage | null;
      readonly total:
        | {
          readonly state: "counted";
          readonly tally: {
            readonly areas: readonly { readonly area: CodeReferenceRecord }[];
            readonly items: readonly { readonly item: AuctionItemAtom }[];
          };
        }
        | { readonly state: "no-bids" | "not-linked" | "not-computed" };
    }, AccountFailure>;
  };
  readonly entered: {
    execute(input: AccountInput): Effect.Effect<{
      readonly auctions: readonly { readonly auctionAttemptId: bigint; readonly bids: readonly { readonly registeredBusinessId: bigint }[] }[];
    }, AccountFailure>;
  };
  readonly areas: Pick<EligibilityAreaReader, "listAreas">;
  readonly notices: Pick<ListOpenAuctions, "execute">;
  readonly clock: Clock;
}

export interface PanelTodayNoticeRecord {
  readonly auctionAttemptId: bigint;
  readonly organizationLabel: string | null;
  readonly itemLabel: string | null;
  readonly floorRate: OpenAuctionRecord["floorRate"];
  readonly closesAt: Temporal.Instant;
  readonly enteredBusinessIds: readonly bigint[];
}

export interface MyPanelTodayRecord {
  readonly asOf: Temporal.Instant;
  readonly day: KstDate;
  readonly total: number;
  readonly notices: readonly PanelTodayNoticeRecord[];
  readonly calculationVersion: string;
  readonly snapshotLineage: MartBuildLineage | null;
  readonly firmRoundLineage: MartBuildLineage | null;
}

export class ListMyPanelToday {
  constructor(private readonly ports: PanelTodayPorts) {}

  execute({ workspaceId }: { readonly workspaceId: bigint }): Effect.Effect<MyPanelTodayRecord, AccountFailure | OpenAuctionCursorInvalid> {
    const { ports } = this;
    return Effect.gen(function* () {
      const account = { workspaceId, businessIds: null };
      const [history, entered, catalog] = yield* Effect.all([
        ports.history.execute(account),
        ports.entered.execute(account),
        Effect.tryPromise({ try: () => ports.areas.listAreas(), catch: (cause) => new ProcurementDependencyUnavailable(cause) }),
      ], { concurrency: "unbounded" });
      // 이력을 세지 못한 계정도 처음 거름이 없는 계정과 같이 전국을 본다. 공고 목록 화면과 같다.
      const recent = history.total.state === "counted"
        ? { areas: history.total.tally.areas.map(({ area }) => area), items: history.total.tally.items.map(({ item }) => item) }
        : { areas: [], items: [] };
      const scope = recentNoticeScope(recent, catalog.groups.map((group) => group.all));
      const day = kstDateOf(ports.clock.now());
      const { query, page } = yield* ports.notices.execute({
        ...EVERY_OPEN_NOTICE,
        eligibilityAreaCodeValueIds: scope.areaIds,
        excludeUnknownEligibility: scope.areaIds !== null,
        itemAtoms: scope.items,
        includeUnknownItem: scope.items !== null,
        closesOnKst: day,
        limit: maxPanelTodayNotices,
      });
      const enteredBy = new Map(entered.auctions.map((auction) => [auction.auctionAttemptId, auction.bids.map((bid) => bid.registeredBusinessId)]));
      return {
        asOf: query.asOf,
        day,
        total: page.sampleCount,
        notices: page.auctions.flatMap((notice) => noticeOf(notice, enteredBy)),
        calculationVersion: `${PANEL_TODAY_CALCULATION_VERSION}+${history.calculationVersion}`,
        snapshotLineage: page.snapshotLineage,
        firmRoundLineage: history.firmRoundLineage,
      };
    });
  }
}

/** 거르지 않은 첫 쪽이다. 공고 목록이 query를 하나도 받지 않았을 때와 같다. */
const EVERY_OPEN_NOTICE = {
  sidoCodeValueId: null,
  sigunguCodeValueIds: null,
  includeUnknownRegion: false,
  searchText: null,
  onlyWithoutBids: false,
  closesWithinHours: null,
  announcedOnKst: null,
  baseAmountMin: null,
  baseAmountMax: null,
  cursor: null,
} as const;

/** 마감 날짜로 걸러 마감 시각이 늘 있다. 타입으로만 null이 남아 있어 여기서 좁힌다. */
function noticeOf(notice: OpenAuctionRecord, enteredBy: ReadonlyMap<bigint, readonly bigint[]>): readonly PanelTodayNoticeRecord[] {
  if (notice.closesAt === null) return [];
  return [{
    auctionAttemptId: notice.auctionAttemptId,
    organizationLabel: notice.organization?.label ?? null,
    itemLabel: notice.itemLabel,
    floorRate: notice.floorRate,
    closesAt: notice.closesAt,
    enteredBusinessIds: enteredBy.get(notice.auctionAttemptId) ?? [],
  }];
}
