/**
 * @module 책임: 머리 찾기 판의 줄(메뉴·지역·학교·공고)과 묶음을 검색어와 응답에서 만든다 — 무엇을 어떤 순서로 몇 줄 보일지와 줄마다 갈 주소를 정한다.
 */
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';
import { Temporal } from '@eatbid/domain';
import { timeText } from '@eatbid/state-words';
import type { Route } from 'next';

import { buildAnalysisRoute, type AnalysisRoute } from '@/routing/analysis';
import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import type { FirmRoute, FirmSearchRoute } from '@/routing/firm';
import { buildResultsRoute, type ResultsRoute } from '@/routing/results';
import { buildSchoolRoute, type SchoolRoute } from '@/routing/school';

import { firmGroup } from './firm-group';

/** 판이 그리는 메뉴 한 칸이다. 위 머리의 메뉴 정의(`nav-config`)가 이 꼴로 들어온다 — capability는 shell을 부르지 않는다. */
export interface HeadSearchMenuItem {
  readonly title: string;
  readonly url: Route;
}

/** 메뉴 묶음 하나다. `label`은 위 메뉴 이름이고 `items`는 그 화면 안 탭이다. `note`는 묶음 옆 작은 글이다. */
export interface HeadSearchMenuGroup {
  readonly label: string;
  readonly items: readonly HeadSearchMenuItem[];
  readonly note?: string;
}

/** 판 맨 아래 `내 사업장` 줄의 사업장 하나다. 고르면 그 사업장의 결과로 간다. */
export interface HeadSearchBusiness {
  readonly businessId: string;
  readonly name: string;
}

/** 판의 한 줄이다. `label`은 줄 이름, `sub`은 오른쪽 작은 글(없으면 null), `href`는 고르면 갈 주소다. */
export interface SearchOption {
  readonly id: string;
  readonly label: string;
  readonly sub: string | null;
  readonly href: SearchHref;
  /** 지금 보고 있는 화면의 탭이다. 빈 칸 판이 그 줄을 칠하고 `aria-current`로 알린다. */
  readonly current?: boolean;
  /** 앞 검색어의 결과라 고를 수 없는 줄이다. 새 결과가 오기 전에 Enter가 다른 곳으로 데려가지 않게 한다. */
  readonly disabled?: boolean;
}

/** 줄이 갈 주소다. 메뉴는 화면 주소, 찾기 결과는 routing builder가 만든 값 붙은 주소다. */
export type SearchHref =
  | Route
  | AnalysisRoute
  | SchoolRoute
  | AuctionRoute
  | ResultsRoute
  | FirmRoute
  | FirmSearchRoute;

/** 한 묶음이다. `value`가 묶음 이름이다(Base UI Combobox 묶음 꼴). */
export interface SearchGroup {
  readonly value: string;
  readonly items: readonly SearchOption[];
  /** 묶음 이름 옆 작은 글(`5곳까지`)이다. */
  readonly note?: string;
  /** 줄을 칩으로 옆에 잇는 묶음(내 사업장)이다. 판 폭 전체를 쓴다. */
  readonly chips?: boolean;
}

/** 두 글자 넘게 친 판에서 맞는 메뉴는 세 줄까지만 위에 둔다 — 찾기 결과가 첫 화면에서 밀려나지 않게 한다(#997 안 2). */
export const TYPED_MENU_LIMIT = 3;

/** 띄어쓰기·대소문자·`/`를 지운 비교 열쇠다. 서버의 지역·학교 고르기와 같은 규칙이라 "경남 김해"가 "경남/김해시"에 맞는다. */
export function searchKey(text: string): string {
  return text
    .normalize('NFC')
    .toLocaleLowerCase('ko-KR')
    .replace(/[\s/]+/gu, '');
}

/** 빈 칸이면 모든 메뉴를 묶음 그대로 보인다 — 묶음 이름이 위 메뉴, 그 아래 줄이 그 화면 안 탭이다. */
export function allMenuGroups(
  groups: readonly HeadSearchMenuGroup[],
  pathname: string | null = null
): SearchGroup[] {
  // 지금 화면은 주소가 가장 길게 맞는 탭 하나다 — `/results/others`에서 `/results`(내 공고)까지 칠하지 않는다.
  const current = groups
    .flatMap((group) => group.items)
    .filter(
      (item) => pathname !== null && (pathname === item.url || pathname.startsWith(`${item.url}/`))
    )
    .toSorted((left, right) => right.url.length - left.url.length)[0];
  return groups
    .filter((group) => group.items.length > 0)
    .map((group) => ({
      value: group.label,
      ...(group.note === undefined ? {} : { note: group.note }),
      items: group.items.map((item) => ({
        id: `menu:${group.label}:${item.url}`,
        label: item.title,
        sub: null,
        href: item.url,
        current: item === current
      }))
    }));
}

/**
 * 이름에 검색어가 든 메뉴를 한 묶음(`메뉴`)으로 모은다. 위 메뉴 이름은 그 화면 첫 탭으로 가며 오른쪽에 `메뉴`, 화면 안 탭은 그 탭이 든 화면을
 * `<메뉴> 화면`으로 적는다 — "성"을 치면 `성적 · 메뉴`와 `사업장별 성적 · 성적 화면`이 함께 선다(#997 안 2). 탭 이름이 메뉴 이름과 같으면 탭 줄은 뺀다.
 */
export function matchMenus(
  groups: readonly HeadSearchMenuGroup[],
  text: string,
  limit?: number
): SearchGroup | null {
  const key = searchKey(text);
  if (key === '') return null;
  const entries: SearchOption[] = groups.flatMap((group) => {
    const first = group.items[0];
    if (first === undefined) return [];
    const head: SearchOption = {
      id: `menu-head:${group.label}`,
      label: group.label,
      sub: '메뉴',
      href: first.url
    };
    const tabs = group.items
      .filter((item) => item.title !== group.label)
      .map((item) => ({
        id: `menu:${group.label}:${item.url}`,
        label: item.title,
        sub: `${group.label} 화면`,
        href: item.url
      }));
    return [head, ...tabs];
  });
  const items = entries.filter((entry) => searchKey(entry.label).includes(key)).slice(0, limit);
  return items.length === 0 ? null : { value: '메뉴', items };
}

/** 내 사업장 줄에 이름으로 세우는 사업장 수다(시안: PC 다섯·좁은 폭 셋). 나머지는 `N곳 모두`가 맡는다 — 사업장 이름이 길어 판이 길어지지 않게 한다. */
export const BUSINESS_CHIPS_DESKTOP = 5;
export const BUSINESS_CHIPS_TOUCH = 3;

/** 사업장이 둘 이상이면 빈 칸 판 맨 아래에 사업장마다 그 결과로 가는 줄을 둔다. 하나면 고를 것이 없어 그리지 않는다. */
export function businessGroup(
  businesses: readonly HeadSearchBusiness[],
  shown = BUSINESS_CHIPS_DESKTOP
): SearchGroup | null {
  if (businesses.length < 2) return null;
  return {
    value: '내 사업장',
    note: `${businesses.length}곳`,
    chips: true,
    items: [
      ...businesses.slice(0, shown).map((business) => ({
        id: `business:${business.businessId}`,
        label: business.name,
        sub: null,
        href: buildResultsRoute({ businessId: business.businessId })
      })),
      {
        id: 'business:all',
        label: `${businesses.length}곳 모두 보기`,
        sub: null,
        href: buildResultsRoute({ businessId: null })
      }
    ]
  };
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
 * 찾기 결과 묶음이다. 순서는 지역 → 학교 → 업체 → 공고번호다(06 §6.4). 업체 묶음은 응답에 opt-in `firms`가 있을 때만 선다(#1005). 비어 있는
 * 묶음은 머리째 뺀다. 공고 줄은 번호 옆에 학교 이름을 붙인다 — 번호만으로는
 * 고른 것이 맞는지 알 수 없다. 오늘은 응답의 `asOf`(KST)다 — 화면이 따로 시계를 읽지 않는다.
 */
export function resultGroups(response: HeadSearchV1Response, text = ''): SearchGroup[] {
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
    ...[firmGroup(response.firms, text)].filter((group) => group !== null),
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
