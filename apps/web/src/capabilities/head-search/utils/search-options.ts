/**
 * @module 책임: 머리 찾기 판의 줄(메뉴·지역·학교·공고)과 묶음을 검색어와 응답에서 만든다 — 무엇을 어떤 순서로 몇 줄 보일지와 줄마다 갈 주소를 정한다.
 */
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';
import { Temporal } from '@eatbid/domain';
import { timeText } from '@eatbid/state-words';
import type { Route } from 'next';

import { buildAnalysisRoute, type AnalysisRoute } from '@/routing/analysis';
import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import { buildSchoolRoute, type SchoolRoute } from '@/routing/school';

/** 판이 그리는 메뉴 한 칸이다. 위 머리의 메뉴 정의(`nav-config`)가 이 꼴로 들어온다 — capability는 shell을 부르지 않는다. */
export interface HeadSearchMenuItem {
  readonly title: string;
  readonly url: Route;
}

export interface HeadSearchMenuGroup {
  readonly label: string;
  readonly items: readonly HeadSearchMenuItem[];
}

/** 판의 한 줄이다. `label`은 줄 이름, `sub`은 오른쪽 작은 글(없으면 null), `href`는 고르면 갈 주소다. */
export interface SearchOption {
  readonly id: string;
  readonly label: string;
  readonly sub: string | null;
  readonly href: SearchHref;
  /** 앞 검색어의 결과라 고를 수 없는 줄이다. 새 결과가 오기 전에 Enter가 다른 곳으로 데려가지 않게 한다. */
  readonly disabled?: boolean;
}

/** 줄이 갈 주소다. 메뉴는 화면 주소, 찾기 결과는 routing builder가 만든 값 붙은 주소다. */
export type SearchHref = Route | AnalysisRoute | SchoolRoute | AuctionRoute;

/** 한 묶음이다. `value`가 묶음 이름이다(Base UI Combobox 묶음 꼴). */
export interface SearchGroup {
  readonly value: string;
  readonly items: readonly SearchOption[];
  /** 묶음 이름 옆 작은 글(`5곳까지`)이다. */
  readonly note?: string;
}

/** 위 머리 메뉴 묶음의 이름이다(`nav-config`의 `navGroups` 첫 묶음). 맞는 메뉴 줄 오른쪽에 `위 메뉴`로 적는다. */
const TOP_MENU_GROUP = '메뉴';

/** 두 글자 넘게 친 판에서 맞는 메뉴는 세 줄까지만 위에 둔다 — 찾기 결과가 첫 화면에서 밀려나지 않게 한다(#997 안 2). */
export const TYPED_MENU_LIMIT = 3;

/** 띄어쓰기·대소문자·`/`를 지운 비교 열쇠다. 서버의 지역·학교 고르기와 같은 규칙이라 "경남 김해"가 "경남/김해시"에 맞는다. */
export function searchKey(text: string): string {
  return text
    .normalize('NFC')
    .toLocaleLowerCase('ko-KR')
    .replace(/[\s/]+/gu, '');
}

/** 묶음마다 메뉴 줄을 만든다. 같은 주소가 두 묶음에 있으면(주소가 아직 없는 탭이 메뉴 주소를 빌린 때) 처음 것만 남긴다. */
function menuOptions(
  groups: readonly HeadSearchMenuGroup[]
): { readonly group: string; readonly option: SearchOption }[] {
  const seen = new Set<string>();
  return groups.flatMap((group) =>
    group.items.flatMap((item) => {
      if (seen.has(item.url)) return [];
      seen.add(item.url);
      return [
        {
          group: group.label,
          option: { id: `menu:${item.url}`, label: item.title, sub: null, href: item.url }
        }
      ];
    })
  );
}

/** 빈 칸이면 모든 메뉴를 묶음 그대로 보인다. */
export function allMenuGroups(groups: readonly HeadSearchMenuGroup[]): SearchGroup[] {
  const options = menuOptions(groups);
  return groups
    .map((group) => ({
      value: group.label,
      items: options.filter((entry) => entry.group === group.label).map((entry) => entry.option)
    }))
    .filter((group) => group.items.length > 0);
}

/** 이름에 검색어가 든 메뉴를 한 묶음(`메뉴`)으로 모은다. 줄 오른쪽에 그 메뉴가 든 묶음 이름을 적어 같은 이름의 칸을 가른다. */
export function matchMenus(
  groups: readonly HeadSearchMenuGroup[],
  text: string,
  limit?: number
): SearchGroup | null {
  const key = searchKey(text);
  if (key === '') return null;
  const items = menuOptions(groups)
    .filter((entry) => searchKey(entry.option.label).includes(key))
    .map((entry) => ({
      ...entry.option,
      sub: entry.group === TOP_MENU_GROUP ? '위 메뉴' : entry.group
    }))
    .slice(0, limit);
  return items.length === 0 ? null : { value: '메뉴', items };
}

/** eaT 지역 라벨 `경남/김해시`를 화면 글 `경남 김해시`로 쓴다. */
function areaText(label: string | null): string | null {
  return label === null ? null : label.replaceAll('/', ' ');
}

function auctionSub(
  auction: HeadSearchV1Response['auctions'][number],
  today: Temporal.PlainDate
): string | null {
  if (auction.deadlineAt === null) return auction.organizationName;
  const deadline = timeText(
    Temporal.Instant.from(auction.deadlineAt).toZonedDateTimeISO('Asia/Seoul'),
    today
  );
  return `${deadline} 마감`;
}

/**
 * 찾기 결과 묶음이다. 순서는 지역 → 학교 → 공고번호다(06 §6.4). 비어 있는 묶음은 머리째 뺀다. 공고 줄은 번호 옆에 학교 이름을 붙인다 — 번호만으로는
 * 고른 것이 맞는지 알 수 없다. 오늘은 응답의 `asOf`(KST)다 — 화면이 따로 시계를 읽지 않는다.
 */
export function resultGroups(response: HeadSearchV1Response): SearchGroup[] {
  const today = Temporal.Instant.from(response.meta.asOf)
    .toZonedDateTimeISO('Asia/Seoul')
    .toPlainDate();
  const groups: SearchGroup[] = [
    {
      value: '지역',
      items: response.areas.map((area) => ({
        id: `area:${area.codeValueId}`,
        label: areaText(area.label) ?? area.code,
        sub: '참가제한지역',
        href: buildAnalysisRoute({ areaId: area.codeValueId, period: '12m', businessId: null })
      }))
    },
    {
      value: '학교',
      note: '5곳까지',
      items: response.organizations.map((organization) => ({
        id: `school:${organization.organizationId}`,
        label: organization.name,
        sub: areaText(organization.area?.label ?? null),
        href: buildSchoolRoute({ organizationId: organization.organizationId })
      }))
    },
    {
      value: '공고번호',
      items: response.auctions.map((auction) => ({
        id: `auction:${auction.auctionId}`,
        label:
          auction.organizationName === null
            ? auction.displayBidNumber
            : `${auction.displayBidNumber} ${auction.organizationName}`,
        sub: auctionSub(auction, today),
        href: buildAuctionRoute({ auctionId: auction.auctionId })
      }))
    }
  ];
  return groups.filter((group) => group.items.length > 0);
}

/** 줄 이름에서 검색어와 맞는 첫 조각이다. 띄어쓰기를 무시하지 않고 친 그대로 찾는다 — 못 찾으면 강조 없이 그린다. */
export function highlightOf(
  label: string,
  text: string
): { readonly before: string; readonly hit: string; readonly after: string } | null {
  const needle = text.trim().toLocaleLowerCase('ko-KR');
  if (needle === '') return null;
  const index = label.toLocaleLowerCase('ko-KR').indexOf(needle);
  if (index < 0) return null;
  return {
    before: label.slice(0, index),
    hit: label.slice(index, index + needle.length),
    after: label.slice(index + needle.length)
  };
}
