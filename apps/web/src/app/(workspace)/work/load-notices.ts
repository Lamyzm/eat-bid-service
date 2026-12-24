/**
 * @module 책임: 넣을 공고의 첫 읽기를 주입받아 두 걸음으로 실행한다. 목록은 최근 넣은 지역과 지역 이름을 알아야 무엇을 물을지 정해지므로 뒤에 읽는다. 못 읽은
 * 것은 비워 두어 브라우저가 다시 부르고, 그래도 실패하면 그 칸이 말한다(#1249).
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import type { MyRecentBidAreasRead, PrivateWorkspaceScope } from '@/api/account';
import type { CurrentSessionRead, MyBusinessesRead } from '@/api/account/server';
import type {
  NoticeListInput,
  NoticeSummaryInput,
  OpenAuctionListV1Response,
  OpenAuctionSummaryV1Response
} from '@/api/auctions';
import type { IntakeStatusV1Response } from '@/api/intake';

import { presentBasis, resolveAreas } from './_utils/areas';
import { catalogInputOf, listInputOf, summaryInputOf } from './_utils/notice-input';
import type { NoticeSearch } from './_utils/notice-search';

/** 어떤 조건으로 읽었는지를 함께 넘긴다. 브라우저가 같은 조건을 다시 묻지 않게 하는 key가 된다. */
interface Read<Input, Value> {
  readonly input: Input;
  readonly data: Value | null;
}

export interface NoticeFirstReads {
  readonly businesses: MyBusinessesV1Response | null;
  readonly recent: MyRecentBidAreasRead | null;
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
  readonly readRecentAreas: (businessIds: readonly string[]) => Promise<MyRecentBidAreasRead>;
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
  const [session, listed, recent, marks, catalog] = await Promise.all([
    dependencies.readSession().catch(() => null),
    dependencies.readBusinesses().catch(() => null),
    dependencies.readRecentAreas(businessIds).catch(() => null),
    dependencies.readMarks().catch(() => null),
    dependencies.readSummary(catalogInput).catch(() => null)
  ]);
  if (recent?.kind === 'forbidden') return { kind: 'forbidden' };
  const scope = scopeOfSession(session);
  if (scope === null) return { kind: 'failed' };
  return {
    kind: 'ready',
    scope,
    reads: {
      businesses: listed?.kind === 'businesses' ? listed.response : null,
      recent,
      marks,
      catalog: { input: catalogInput, data: catalog },
      ...(await readFiltered(dependencies, { search, today, recent, catalog }))
    }
  };
}

async function readFiltered(
  { readList, readSummary }: Pick<NoticesDependencies, 'readList' | 'readSummary'>,
  {
    search,
    today,
    recent,
    catalog
  }: {
    readonly search: NoticeSearch;
    readonly today: string;
    readonly recent: MyRecentBidAreasRead | null;
    readonly catalog: OpenAuctionSummaryV1Response | null;
  }
): Promise<Pick<NoticeFirstReads, 'list' | 'summary'>> {
  if (recent?.kind !== 'areas' || catalog === null) return { list: null, summary: null };
  const basis = presentBasis(catalog, recent.response);
  const { ids } = resolveAreas({ chosen: search.area, without: search.without }, basis);
  const recentIds = resolveAreas({ chosen: null, without: [] }, basis).ids;
  const filter = { search, areaIds: ids, today };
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
