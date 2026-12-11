/**
 * @module 책임: 머리 검색 응답과 최근 본 기록을 팔레트의 묶음·줄(이름·곁 글·오른쪽 수·가는 주소)로 조립한다(#321).
 *
 * 팔레트는 종류마다 몇 줄만 보이고 나머지는 모두 보기 줄로 검색 화면에 넘긴다. 마감 전 공고는 첫 학교 아래에만 두 줄 단다 —
 * 학교마다 달면 세 학교가 아홉 줄이 되어 지역 묶음이 첫 화면 밖으로 밀린다(시안 1b).
 */
import type { SearchDirectoryV1Response } from '@eatbid/contracts/api/v1/directory';

import { buildAreaAnalysisRoute, type AreaAnalysisRoute } from '@/routing/area-analysis';
import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import { buildSchoolRoute, type SchoolRoute } from '@/routing/school';
import { buildSearchRoute, type SearchRoute } from '@/routing/search';
import { formatCount } from '@/shared/lib/number-format';

import {
  areaCountText,
  areaName,
  auctionDayText,
  closesText,
  countedFloorText,
  floorRateText,
  openAuctionCountText,
  openAuctionTitle
} from './directory-text';
import type { RecentKind, RecentView } from './recent-views';

export type PaletteRoute = SchoolRoute | AuctionRoute | AreaAnalysisRoute | SearchRoute;

export interface PaletteItem {
  readonly key: string;
  readonly href: PaletteRoute;
  /** 읽는 프로그램이 읽는 줄 전체 이름이다. 보이는 칸을 쉼표로 이어 줄 하나가 한 문장으로 들린다. */
  readonly label: string;
  readonly name: string;
  /** 섞인 묶음(최근 본)에서만 이름 앞에 종류 칩을 단다. */
  readonly kind: RecentKind | null;
  readonly meta: string | null;
  readonly right: string | null;
  readonly shape: 'row' | 'sub' | 'more';
  /** 검색어를 이름 안에서 칠할지다. 공고번호 줄은 번호 자체가 검색어라 칠하지 않는다. */
  readonly highlight: boolean;
  /** 열 때 최근 본에 남길 것이다. 모두 보기 줄은 남기지 않는다. */
  readonly recent: RecentView | null;
}

export interface PaletteGroup {
  readonly key: string;
  readonly heading: string;
  readonly items: readonly PaletteItem[];
  /** 묶음의 수가 어떤 공고를 센 것인지다. 지역 수는 하한율 조건이 붙은 수라 팔레트 바닥에 그 조건을 적는다. */
  readonly note: string | null;
}

const KIND_TEXT: Record<RecentKind, string> = {
  organization: '학교',
  area: '지역',
  auction: '공고'
};
const OPEN_AUCTION_ROWS = 2;

function hrefOf(view: RecentView): PaletteRoute {
  switch (view.kind) {
    case 'organization':
      return buildSchoolRoute({ organizationId: view.id });
    case 'area':
      return buildAreaAnalysisRoute({ area: view.id });
    case 'auction':
      return buildAuctionRoute({ auctionId: view.id });
  }
}

export function recentGroup(views: readonly RecentView[]): PaletteGroup | null {
  if (views.length === 0) return null;
  return {
    key: 'recent',
    heading: '최근 본 항목',
    note: null,
    items: views.map((view) => ({
      key: `recent:${view.kind}:${view.id}`,
      href: hrefOf(view),
      label: `${view.label}, ${KIND_TEXT[view.kind]}`,
      name: view.label,
      kind: view.kind,
      meta: null,
      right: null,
      shape: 'row',
      highlight: false,
      recent: view
    }))
  };
}

function moreItem(key: string, text: string, href: SearchRoute): PaletteItem {
  return {
    key,
    href,
    label: text,
    name: text,
    kind: null,
    meta: null,
    right: null,
    shape: 'more',
    highlight: false,
    recent: null
  };
}

function withoutSchool(school: string, title: string): string {
  const rest = title.startsWith(school) ? title.slice(school.length).trim() : title;
  return rest === '' ? title : rest;
}

/** 공고 제목 앞에 학교 이름을 붙인다. eaT 제목이 이미 학교 이름으로 시작하면 두 번 적지 않는다. */
function withSchool(school: string, title: string): string {
  return title.startsWith(school) ? title : `${school} ${title}`;
}

function joined(parts: readonly (string | null)[]): string {
  return parts.filter((part): part is string => part !== null && part !== '').join(', ');
}

export function resultGroups(response: SearchDirectoryV1Response): readonly PaletteGroup[] {
  const q = response.query.q;
  const groups: PaletteGroup[] = [];
  const organizations = response.organizations;
  if (organizations !== null && organizations.rows.length > 0) {
    const items = organizations.rows.flatMap((organization, index): PaletteItem[] => {
      const row: PaletteItem = {
        key: `organization:${organization.organizationId}`,
        href: buildSchoolRoute({ organizationId: organization.organizationId }),
        label: joined([organization.label, openAuctionCountText(organization)]),
        name: organization.label,
        kind: null,
        meta: null,
        right: openAuctionCountText(organization),
        shape: 'row',
        highlight: true,
        recent: { kind: 'organization', id: organization.organizationId, label: organization.label }
      };
      if (index > 0) return [row];
      const subs = organization.openAuctions
        .slice(0, OPEN_AUCTION_ROWS)
        .map((auction): PaletteItem => {
          const title = openAuctionTitle(auction);
          // 바로 위 줄이 그 학교라 줄 안에서는 학교 이름을 떼고 공고명만 보인다. eaT 제목이 학교 이름으로 시작하는 일이 많다.
          const shown = withoutSchool(organization.label, title);
          const floor = auction.floorRate === null ? null : floorRateText(auction.floorRate.value);
          return {
            key: `organization:${organization.organizationId}:auction:${auction.auctionAttemptId}`,
            href: buildAuctionRoute({ auctionId: auction.auctionAttemptId }),
            // 줄 안에서는 학교 이름을 빼고 그리지만 읽을 때는 어느 학교 공고인지 앞에 붙인다(시안 1b 주석).
            label: joined([organization.label, shown, closesText(auction), floor, '공고']),
            name: shown,
            kind: null,
            meta: closesText(auction),
            right: floor,
            shape: 'sub',
            highlight: false,
            recent: {
              kind: 'auction',
              id: auction.auctionAttemptId,
              label: withSchool(organization.label, title)
            }
          };
        });
      return [row, ...subs];
    });
    if (organizations.totalCount > organizations.rows.length) {
      items.push(
        moreItem(
          'organization:more',
          `학교 ${formatCount(organizations.totalCount, '곳')} 더 보기`,
          buildSearchRoute({ q, kind: 'organization' })
        )
      );
    }
    groups.push({ key: 'organization', heading: '학교', items, note: null });
  }
  const areas = response.areas;
  if (areas !== null && areas.rows.length > 0) {
    const items = areas.rows.map((row): PaletteItem => {
      const name = `참가제한지역 ${areaName(row.area)}`;
      return {
        key: `area:${row.area.codeValueId}`,
        href: buildAreaAnalysisRoute({ area: row.area.codeValueId }),
        label: joined([name, areaCountText(row)]),
        name,
        kind: null,
        meta: null,
        right: areaCountText(row),
        shape: 'row',
        highlight: true,
        recent: { kind: 'area', id: row.area.codeValueId, label: name }
      };
    });
    if (areas.totalCount > areas.rows.length) {
      items.push(
        moreItem(
          'area:more',
          `지역 ${formatCount(areas.totalCount, '곳')} 더 보기`,
          buildSearchRoute({ q, kind: 'area' })
        )
      );
    }
    groups.push({
      key: 'area',
      heading: '지역',
      items,
      note: countedFloorText(areas.floorRate.value)
    });
  }
  const auctions = response.auctions;
  if (auctions !== null && auctions.rows.length > 0) {
    const items = auctions.rows.map((row): PaletteItem => {
      const school = row.organization?.label ?? null;
      const name = school === null ? row.title : withSchool(school, row.title);
      const day = auctionDayText(row);
      return {
        key: `auction:${row.auctionAttemptId}`,
        href: buildAuctionRoute({ auctionId: row.auctionAttemptId }),
        label: joined([row.displayBidNo, name, day]),
        name,
        kind: null,
        meta: row.displayBidNo,
        right: day,
        shape: 'row',
        highlight: false,
        recent: { kind: 'auction', id: row.auctionAttemptId, label: name }
      };
    });
    if (auctions.totalCount > auctions.rows.length) {
      items.push(
        moreItem(
          'auction:more',
          `공고 ${formatCount(auctions.totalCount)} 더 보기`,
          buildSearchRoute({ q, kind: 'auction' })
        )
      );
    }
    groups.push({ key: 'auction', heading: '공고', items, note: null });
  }
  return groups;
}
