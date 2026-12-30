/**
 * @module 책임: 시계 칸의 첫 읽기를 주입받아 차례로 실행한다. 최근 넣은 지역과 품목을 알아야 그날의 공고를 묻고, 공고를 알아야 값이 있는지를 묻는다. 오늘의 읽기는 홈
 * 집계를 몰라도 되어 집계와 나란히 하고, 오늘 남은 마감이 없으면 집계를 받은 뒤 다음 마감일도 읽는다. 못 읽은 것은 비워 두어 브라우저가 이어서 부르고, 그래도 실패하면
 * 그 칸이 말한다(#1546).
 */
import { maxNoticeValueIds } from '@eatbid/contracts/api/v1/me';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import type {
  MyBidHistoryRead,
  MyEnteredAuctionsRead,
  MyNoticeValueStatesRead
} from '@/api/account';
import type {
  NoticeListInput,
  NoticeSummaryInput,
  OpenAuctionListV1Response,
  OpenAuctionSummaryV1Response
} from '@/api/auctions';
import { catalogInputOf, type NoticeFilter } from '@/entities/open-notice/utils/notice-input';
import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { countToday, nextDayNeed } from './_clock/utils/day-count';
import { dayAhead, dayFilter, dayListInput, daySummaryInput } from './_clock/utils/day-input';
import { idPages } from './_clock/utils/id-pages';

/** 어떤 물음의 답인지 함께 넘긴다. 브라우저가 같은 것을 다시 묻지 않게 하는 key가 된다. */
interface Read<Input, Value> {
  readonly input: Input;
  /** 못 읽었으면 null이다. */
  readonly data: Value | null;
}

type StatesRead = Read<readonly string[], MyNoticeValueStatesRead>;

export interface DayRead {
  readonly summary: Read<NoticeSummaryInput, OpenAuctionSummaryV1Response>;
  /** 첫 쪽이다. 묻지 않았으면 null이다. */
  readonly list: Read<NoticeListInput, OpenAuctionListV1Response> | null;
  readonly states: readonly StatesRead[];
}

export interface DayFirstReads {
  readonly history: MyBidHistoryRead | null;
  readonly entered: MyEnteredAuctionsRead | null;
  readonly catalog: Read<NoticeSummaryInput, OpenAuctionSummaryV1Response>;
  readonly days: readonly DayRead[];
}

export interface DayDependencies {
  /** 고른 사업장이다. 비면 계정의 모든 사업장이다. */
  readonly businessIds: readonly string[];
  readonly readHistory: (businessIds: readonly string[]) => Promise<MyBidHistoryRead>;
  readonly readEntered: (businessIds: readonly string[]) => Promise<MyEnteredAuctionsRead>;
  readonly readCatalog: (input: NoticeSummaryInput) => Promise<OpenAuctionSummaryV1Response>;
  readonly readDay: (input: NoticeSummaryInput) => Promise<OpenAuctionSummaryV1Response>;
  readonly readList: (input: NoticeListInput) => Promise<OpenAuctionListV1Response | null>;
  readonly readStates: (input: {
    readonly businessIds: readonly string[];
    readonly auctionIds: readonly string[];
  }) => Promise<MyNoticeValueStatesRead>;
}

async function readOneDay(
  { businessIds, readDay, readList, readStates }: DayDependencies,
  filter: NoticeFilter,
  withList: boolean
): Promise<DayRead> {
  const summaryInput = daySummaryInput(filter);
  const listInput = dayListInput(filter);
  const [summary, list] = await Promise.all([
    readDay(summaryInput).catch(() => null),
    withList ? readList(listInput).catch(() => null) : null
  ]);
  const ids = list?.auctions.map(({ auctionAttemptId }) => auctionAttemptId) ?? [];
  const states = await Promise.all(
    idPages(ids, maxNoticeValueIds).map(async (auctionIds) => ({
      input: auctionIds,
      data: await readStates({ businessIds, auctionIds }).catch(() => null)
    }))
  );
  return {
    summary: { input: summaryInput, data: summary },
    list: withList ? { input: listInput, data: list } : null,
    states
  };
}

/** 오늘 남은 마감이 없을 때 이어 읽을 날과, 그날의 공고까지 보이는지다. 브라우저의 `useClockBoard`와 같은 함수로 정한다. */
function dayAfter(home: MyHomeV2Response, { summary, list }: DayRead) {
  const { today } = home;
  const ahead = summary.data === null ? null : dayAhead(today, summary.data);
  if (ahead?.nextDay == null || list?.data == null) return null;
  const now = instantMilliseconds(home.basis.asOf);
  const count = countToday(
    home,
    ahead.summary,
    {
      notices: list.data.auctions,
      isComplete: list.data.nextCursor === null,
      entered: null,
      states: null
    },
    now
  );
  const need = nextDayNeed(count, now);
  return need?.isShown === true ? { day: ahead.nextDay, withList: need.reads === 'notices' } : null;
}

/** 오늘의 읽기다. 어느 공고를 셀지 모르거나 사업장이 없는 계정이면 묻지 않아 `day`가 null이다. */
async function readToday(dependencies: DayDependencies, today: string) {
  const { businessIds, readHistory, readEntered, readCatalog } = dependencies;
  const catalogInput = catalogInputOf(today);
  const [history, entered, catalog] = await Promise.all([
    readHistory(businessIds).catch(() => null),
    readEntered(businessIds).catch(() => null),
    readCatalog(catalogInput).catch(() => null)
  ]);
  const shared = { history, entered, catalog: { input: catalogInput, data: catalog } };
  if (history?.kind !== 'history' || history.response.businesses.length === 0 || catalog === null)
    return { shared, day: null };
  const filterOf = (day: string) => dayFilter(day, today, catalog, history.response);
  return { shared, day: { read: await readOneDay(dependencies, filterOf(today), true), filterOf } };
}

/**
 * 오늘의 읽기를 바로 시작하고, 홈 집계를 받아 마저 읽는 함수를 돌려준다. 집계를 받은 뒤에 시작하면 시계 칸이 왕복 세 번만큼 늦게 선다.
 * @param today 집계가 돌아오기 전이라 서버 시계로 정한 오늘이다. 자정에 걸쳐 집계의 오늘과 다르면 집계의 오늘로 다시 읽는다.
 */
export function startDay(
  dependencies: DayDependencies,
  today: string
): (home: MyHomeV2Response) => Promise<DayFirstReads> {
  const started = readToday(dependencies, today);
  return async (home) => {
    const { shared, day } = await (home.today === today
      ? started
      : readToday(dependencies, home.today));
    if (day === null) return { ...shared, days: [] };
    const next = dayAfter(home, day.read);
    return {
      ...shared,
      days:
        next === null
          ? [day.read]
          : [day.read, await readOneDay(dependencies, day.filterOf(next.day), next.withList)]
    };
  };
}
