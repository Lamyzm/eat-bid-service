/**
 * @module 책임: 하루에 들어온 새 공고와 결과를 받은 시각으로 묶어 늦은 묶음부터 한 쪽, 또는 묶음 하나의 나머지를 읽는 use case다. 어느 날의 목록인지도 여기서
 * 정한다(#1182).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import type { Effect } from "effect";

import { kstDateOf, type KstDate } from "../../../procurement/domain/kst-day";

import { foldedSidoHosts } from "./folded-sidos";
import type { FeedFilter, FeedGroupPick, FeedPagePick, FeedRecord, NationalBoardReader, NationalBoardSnapshot } from "./national-board-reader";
import { dayWindow, nationalDay, readNational, type NationalBasis, type NationalBoardUnavailable, type NationalDay } from "./national-day";

/** 쪽을 이어 읽거나(`before`가 null이면 첫 쪽) 묶음 하나를 이어 읽는다. */
export type NationalFeedPick =
  | { readonly kind: "page"; readonly before: Temporal.Instant | null }
  | { readonly kind: "group"; readonly group: Pick<FeedGroupPick, "kind" | "arrivedAt" | "after"> };

export interface NationalFeedInput {
  readonly filter: FeedFilter;
  readonly pick: NationalFeedPick;
}

export interface NationalFeed extends Omit<FeedRecord, "hasMore">, NationalBasis {
  /** 목록이 보이는 날이다. 오늘(`day`) 들어온 소식이 하나도 없을 때만 지난 날이다. */
  readonly listedDay: KstDate;
  /** 다음 쪽을 읽을 시각이다. 이 쪽에서 가장 이른 묶음의 시각이고, 더 없거나 묶음 하나를 읽었으면 null이다. */
  readonly before: Temporal.Instant | null;
}

/** 공개 계약의 쪽 크기 셋이다. 응답 schema의 상한과 어긋나지 않게 module이 계약 상수를 넘긴다. */
export interface NationalFeedPaging extends Omit<FeedPagePick, "before"> {
  readonly groupRows: number;
}

/**
 * 오늘 들어온 소식이 없을 때 거슬러 찾는 날 수다. 긴 연휴를 넘기되 수집이 오래 멈춘 옛 소식까지 가지는 않는다. 새 공고는 지금 eaT 목록에 있는 공고의
 * 스냅숏에서 읽으므로, 지난 날의 목록에는 그 사이 마감해 목록에서 빠진 공고가 없다.
 */
const LOOKBACK_DAYS = 7;
/** 이어 읽기를 받는 날 수다. 가장 먼 날의 목록을 보던 화면이 자정을 넘겨 이어 읽어도 같은 날을 읽게 하루 더 둔다. */
const CONTINUED_DAYS = LOOKBACK_DAYS + 1;

/** 이어 읽을 자리의 시각이다. 첫 쪽이면 null이다. */
function continuedFrom(pick: NationalFeedPick): Temporal.Instant | null {
  return pick.kind === "page" ? pick.before : pick.group.arrivedAt;
}

export class ReadNationalFeed {
  constructor(
    private readonly reader: NationalBoardReader,
    private readonly clock: Clock,
    private readonly paging: NationalFeedPaging,
  ) {}

  execute({ filter, pick }: NationalFeedInput): Effect.Effect<NationalFeed, NationalBoardUnavailable> {
    const { day, window } = nationalDay(this.clock);
    const { instants, rowsPerGroup, groupRows } = this.paging;
    return readNational(() => this.reader.inSnapshot(async (snapshot) => {
      const listedDay = await this.listedDay(snapshot, { day, window }, continuedFrom(pick));
      const listed = dayWindow(listedDay, window.asOf);
      const widened = await this.widened(snapshot, filter, window.asOf);
      const feed = pick.kind === "page"
        ? await snapshot.feedPage(listed, widened, { before: pick.before, instants, rowsPerGroup })
        : await snapshot.feedGroup(listed, widened, { ...pick.group, rows: groupRows });
      return {
        day,
        window,
        listedDay,
        builds: snapshot.builds,
        roundSummary: snapshot.roundSummary,
        total: feed.total,
        groups: feed.groups,
        before: feed.hasMore ? feed.groups.at(-1)?.arrivedAt ?? null : null,
      };
    }));
  }

  /** 지도에 선 시도를 고르면 그 수에 든 통합 전 시도의 줄도 함께 거른다. */
  private async widened(snapshot: NationalBoardSnapshot, filter: FeedFilter, asOf: Temporal.Instant): Promise<FeedFilter> {
    if (filter.sidoId === null) return filter;
    const folded = [...foldedSidoHosts(await snapshot.regionCodes(asOf))].flatMap(([from, host]) => host === filter.sidoId ? [from] : []);
    return folded.length === 0 ? filter : { ...filter, foldedSidoIds: folded };
  }

  /**
   * 오늘 들어온 소식이 있으면 오늘, 없으면 가장 최근에 들어온 날이다. 거름과 상관없이 전국으로 정한다 — 고른 지역마다 다른 날의 목록이 섞이지
   * 않는다. 이어 읽을 때는 이어 읽는 묶음이 들어온 날이다. 그 사이 새 소식이 들어와도 읽던 날을 끝까지 읽는다.
   */
  private async listedDay(snapshot: NationalBoardSnapshot, { day, window }: NationalDay, continued: Temporal.Instant | null): Promise<KstDate> {
    const earliest = window.from.subtract({ hours: 24 * (continued === null ? LOOKBACK_DAYS : CONTINUED_DAYS) });
    const arrival = continued ?? await snapshot.latestArrival(earliest, window.until);
    if (arrival === null) return day;
    const known = Temporal.Instant.compare(arrival, earliest) >= 0 && Temporal.Instant.compare(arrival, window.until) < 0;
    return known ? kstDateOf(arrival) : day;
  }
}
