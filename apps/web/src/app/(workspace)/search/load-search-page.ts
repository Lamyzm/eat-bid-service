/**
 * @module 책임: 검색 화면이 그릴 것(검색어 없음·읽기 실패·찾은 결과의 탭과 표)을 검색어와 고른 탭에서 조립한다(#321).
 *
 * 탭의 수는 종류마다 몇 줄만 묻는 가벼운 검색에서, 표는 고른 종류만 많이 묻는 검색에서 온다. 공고번호로 찾으면 학교·지역을 묻지
 * 않으므로 그 탭은 아예 없다. 주소의 탭이 없는 종류를 가리키면 있는 첫 탭을 연다.
 */
import type { SearchDirectoryV1Response } from '@eatbid/contracts/api/v1/directory';
import { searchDirectoryQuerySchema } from '@eatbid/contracts/api/v1/directory';

import type { SearchDirectoryRead } from '@/api/directory/server';
import { areaName, auctionDayText, floorRateText } from '@/capabilities/head-search';
import { buildAreaAnalysisRoute, type AreaAnalysisRoute } from '@/routing/area-analysis';
import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import { buildSchoolRoute, type SchoolRoute } from '@/routing/school';
import { buildSearchRoute, type SearchRoute } from '@/routing/search';
import { formatCount } from '@/shared/lib/number-format';

import type { SearchKind, SearchPageSearch } from './_utils/search-search';

export interface SearchTab {
  readonly kind: SearchKind;
  readonly label: string;
  readonly count: string;
  readonly href: SearchRoute;
  readonly current: boolean;
}

export type SearchTable =
  | {
      readonly kind: 'organization';
      readonly rows: readonly {
        readonly key: string;
        readonly name: string;
        readonly href: SchoolRoute;
        readonly open: string;
      }[];
    }
  | {
      readonly kind: 'area';
      readonly rows: readonly {
        readonly key: string;
        readonly name: string;
        readonly href: AreaAnalysisRoute;
        readonly count: string;
      }[];
    }
  | {
      readonly kind: 'auction';
      readonly rows: readonly {
        readonly key: string;
        readonly bidNo: string;
        readonly name: string;
        readonly href: AuctionRoute;
        readonly day: string | null;
      }[];
    };

export type SearchPageView =
  | { readonly kind: 'blank' }
  | { readonly kind: 'read-failed'; readonly q: string }
  | {
      readonly kind: 'found';
      readonly q: string;
      readonly tabs: readonly SearchTab[];
      readonly table: SearchTable | null;
      /** 표의 수가 무엇을 센 것인지다. 지역 탭에서만 기간과 하한율 조건을 적는다. */
      readonly note: string | null;
      /** 표가 다 담지 못한 줄 수다. 넘치지 않으면 `null`이다. */
      readonly hidden: number | null;
    };

export interface SearchPageDependencies {
  readonly search: SearchPageSearch;
  readonly read: (input: {
    readonly q: string;
    readonly kind?: SearchKind;
  }) => Promise<SearchDirectoryRead>;
}

const TAB_TEXT: Record<SearchKind, { readonly label: string; readonly unit: string }> = {
  organization: { label: '학교', unit: '곳' },
  area: { label: '지역', unit: '곳' },
  auction: { label: '공고', unit: '건' }
};

function groupOf(response: SearchDirectoryV1Response, kind: SearchKind) {
  switch (kind) {
    case 'organization':
      return response.organizations;
    case 'area':
      return response.areas;
    case 'auction':
      return response.auctions;
  }
}

function tableOf(response: SearchDirectoryV1Response, kind: SearchKind): SearchTable | null {
  switch (kind) {
    case 'organization':
      return response.organizations === null
        ? null
        : {
            kind,
            rows: response.organizations.rows.map((row) => ({
              key: row.organizationId,
              name: row.label,
              href: buildSchoolRoute({ organizationId: row.organizationId }),
              open: formatCount(row.openAuctionCount)
            }))
          };
    case 'area':
      return response.areas === null
        ? null
        : {
            kind,
            rows: response.areas.rows.map((row) => ({
              key: row.area.codeValueId,
              name: areaName(row.area),
              href: buildAreaAnalysisRoute({ area: row.area.codeValueId }),
              count: formatCount(row.auctionCount)
            }))
          };
    case 'auction':
      return response.auctions === null
        ? null
        : {
            kind,
            rows: response.auctions.rows.map((row) => ({
              key: row.auctionAttemptId,
              bidNo: row.displayBidNo,
              name:
                row.organization === null ||
                row.organization.label === null ||
                row.title.startsWith(row.organization.label)
                  ? row.title
                  : `${row.organization.label} ${row.title}`,
              href: buildAuctionRoute({ auctionId: row.auctionAttemptId }),
              day: auctionDayText(row)
            }))
          };
  }
}

function monthText(month: string): string {
  const [year = '', number = ''] = month.split('-');
  return `${year}년 ${number.replace(/^0/, '')}월`;
}

export async function loadSearchPage({
  search,
  read
}: SearchPageDependencies): Promise<SearchPageView> {
  const q = search.q?.trim() ?? '';
  if (!searchDirectoryQuerySchema.shape.q.safeParse(q).success) return { kind: 'blank' };
  const overview = await read({ q });
  if (overview.kind === 'read-failed') return { kind: 'read-failed', q };
  // 찾은 것이 없는 종류는 탭을 세우지 않는다. 이름으로 찾으면 공고 탭이 늘 0건이라 고를 까닭이 없는 탭이 된다.
  const present = (['organization', 'area', 'auction'] as const).filter(
    (kind) => (groupOf(overview.response, kind)?.totalCount ?? 0) > 0
  );
  const selected =
    present.find((kind) => kind === (search.kind ?? 'organization')) ?? present[0] ?? null;
  const tabs = present.map((kind) => ({
    kind,
    label: TAB_TEXT[kind].label,
    count: formatCount(groupOf(overview.response, kind)?.totalCount ?? 0, TAB_TEXT[kind].unit),
    href: buildSearchRoute({ q, kind }),
    current: kind === selected
  }));
  if (selected === null) return { kind: 'found', q, tabs, table: null, note: null, hidden: null };
  const detail = await read({ q, kind: selected });
  if (detail.kind === 'read-failed') return { kind: 'read-failed', q };
  const group = groupOf(detail.response, selected);
  const areas = detail.response.areas;
  return {
    kind: 'found',
    q,
    tabs,
    table: tableOf(detail.response, selected),
    note:
      selected === 'area' && areas !== null
        ? `${monthText(areas.window.fromMonth)}부터 ${monthText(areas.window.throughMonth)}까지 ${floorRateText(areas.floorRate.value)} 공고 수예요`
        : null,
    hidden:
      group !== null && group.totalCount > group.rows.length
        ? group.totalCount - group.rows.length
        : null
  };
}
