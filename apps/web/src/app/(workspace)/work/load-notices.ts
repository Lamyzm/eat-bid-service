/**
 * @module 책임: 넣을 공고의 첫 읽기를 주입받아 두 걸음으로 실행한다. 목록은 최근 넣은 지역·품목과 지역 이름을 알아야 무엇을 물을지 정해지므로 뒤에 읽는다. 못 읽은
 * 것은 비워 두어 브라우저가 다시 부르고, 그래도 실패하면 그 칸이 말한다(#1249).
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import type { MyBidHistoryRead, PrivateWorkspaceScope } from '@/api/account';
import type { CurrentSessionRead, MyBusinessesRead } from '@/api/account/server';
import type {
  NoticeListInput,
  NoticeSummaryInput,
  OpenAuctionListV1Response,
  OpenAuctionSummaryV1Response
} from '@/api/auctions';
import type { IntakeStatusV1Response } from '@/api/intake';

import { hasUnnamed } from '@/entities/open-notice/utils/areas';
import { presentFilter } from '@/entities/open-notice/utils/notice-filter';
import {
  catalogInputOf,
  listInputOf,
  summaryInputOf
} from '@/entities/open-notice/utils/notice-input';
import type { NoticeSearch } from '@/entities/open-notice/utils/notice-search';

/** 어떤 조건으로 읽었는지를 함께 넘긴다. 브라우저가 같은 조건을 다시 묻지 않게 하는 key가 된다. */
interface Read<Input, Value> {
  readonly input: Input;
  readonly data: Value | null;
}

export interface NoticeFirstReads {
  readonly businesses: MyBusinessesV1Response | null;
  readonly history: MyBidHistoryRead | null;
  readonly marks: IntakeStatusV1Response | null;
  readonly catalog: Read<NoticeSummaryInput, OpenAuctionSummaryV1Response>;
  /** 앞 걸음을 못 읽어 조건을 정하지 못했으면 null이다. */
  readonly summary: Read<NoticeSummaryInput, OpenAuctionSummaryV1Response> | null;
  readonly list: Read<NoticeListInput, OpenAuctionListV1Response> | null;
}

export type NoticesLoad =
  | {
      readonly kind: 'ready';
      readonly scope: PrivateWorkspaceScope;
      readonly reads: NoticeFirstReads;
    }
  /** 주소의 사업장이 이 계정의 것이 아니다. */
  | { readonly kind: 'forbidden' }
  /** 어느 계정의 화면인지 몰라 칸을 그릴 수 없다. */
  | { readonly kind: 'failed' };

export interface NoticesDependencies {
  readonly businessIds: readonly string[];
  readonly search: NoticeSearch;
  /** 서버가 이 화면을 그리는 KST 날이다. */
  readonly today: string;
  readonly readSession: () => Promise<CurrentSessionRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readHistory: (businessIds: readonly string[]) => Promise<MyBidHistoryRead>;
  readonly readMarks: () => Promise<IntakeStatusV1Response>;
  readonly readSummary: (input: NoticeSummaryInput) => Promise<OpenAuctionSummaryV1Response>;
  readonly readList: (input: NoticeListInput) => Promise<OpenAuctionListV1Response | null>;
}

function scopeOfSession(session: CurrentSessionRead | null): PrivateWorkspaceScope | null {
  if (session?.kind !== 'session' || session.response.state !== 'active') return null;
  const { principalId, workspace } = session.response;
  return { principalId, workspaceId: workspace.workspaceId };
}

export async function loadNotices(dependencies: NoticesDependencies): Promise<NoticesLoad> {
  const { businessIds, search, today } = dependencies;
  const catalogInput = catalogInputOf(today);
  const [session, listed, history, marks, catalog] = await Promise.all([
    dependencies.readSession().catch(() => null),
    dependencies.readBusinesses().catch(() => null),
    dependencies.readHistory(businessIds).catch(() => null),
    dependencies.readMarks().catch(() => null),
    dependencies.readSummary(catalogInput).catch(() => null)
  ]);
  if (history?.kind === 'forbidden') return { kind: 'forbidden' };
  const scope = scopeOfSession(session);
  if (scope === null) return { kind: 'failed' };
  return {
    kind: 'ready',
    scope,
    reads: {
      businesses: listed?.kind === 'businesses' ? listed.response : null,
      history,
      marks,
      catalog: { input: catalogInput, data: catalog },
      ...(await readFiltered(dependencies, { search, today, history, catalog }))
    }
  };
}

async function readFiltered(
  { readList, readSummary }: Pick<NoticesDependencies, 'readList' | 'readSummary'>,
  {
    search,
    today,
    history,
    catalog
  }: {
    readonly search: NoticeSearch;
    readonly today: string;
    readonly history: MyBidHistoryRead | null;
    readonly catalog: OpenAuctionSummaryV1Response | null;
  }
): Promise<Pick<NoticeFirstReads, 'list' | 'summary'>> {
  if (history?.kind !== 'history' || catalog === null) return { list: null, summary: null };
  const { filter, areas, recentIds } = presentFilter(search, today, catalog, history.response);
  // 고른 지역의 이름을 모르면 함께 켤 시도 전체도 몰라 브라우저가 묻는 조건과 어긋난다. 드문 일이라 브라우저가 이름부터 찾게 둔다.
  if (hasUnnamed(areas)) return { list: null, summary: null };
  const listInput = listInputOf(filter);
  const summaryInput = summaryInputOf(filter, recentIds);
  const [list, summary] = await Promise.all([
    readList(listInput).catch(() => null),
    readSummary(summaryInput).catch(() => null)
  ]);
  return {
    list: { input: listInput, data: list },
    summary: { input: summaryInput, data: summary }
  };
}
