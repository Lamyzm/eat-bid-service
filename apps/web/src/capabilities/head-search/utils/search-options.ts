/**
 * @module 책임: 머리 찾기 판이 그리는 줄과 묶음의 자료형, 그리고 응답 없이 만드는 묶음 — 화면 바로 가기·맞는 화면·내 사업장 — 을 소유한다.
 * 서버 결과 묶음은 `result-groups`, 최근 찾은 것도 그 파일의 `recentGroup`이 만든다.
 */
import type { Route } from 'next';

import type { AnalysisRoute } from '@/routing/analysis';
import type { AuctionRoute } from '@/routing/auction';
import type { FirmRoute, FirmSearchRoute } from '@/routing/firm';
import { buildResultsRoute, type ResultsRoute } from '@/routing/results';
import type { SchoolRoute } from '@/routing/school';

import type { RecentPlace } from './recent-place';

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

/** `내 사업장` 줄의 사업장 하나다. 고르면 그 사업장의 결과로 간다. */
export interface HeadSearchBusiness {
  readonly businessId: string;
  readonly name: string;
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

/** 줄의 종류다. 앞의 다섯은 종류 그림을 달고, `more`·`business`·`action`·`waiting`은 그림이 없다. */
export type SearchOptionKind =
  | 'school'
  | 'firm'
  | 'area'
  | 'auction'
  | 'menu'
  | 'business'
  | 'more'
  | 'action'
  | 'waiting';

/** 판의 한 줄이다. `label`은 줄 이름, `sub`은 이름 아래 작은 글(없으면 null)이다. */
export interface SearchOption {
  readonly id: string;
  readonly kind: SearchOptionKind;
  readonly label: string;
  readonly sub: string | null;
  /** 고르면 갈 주소다. 검색어만 바꾸는 줄(`refine`)과 찾는 중 자리는 null이다. */
  readonly href: SearchHref | null;
  /** 고르면 칸에 넣을 검색어다. 화면을 옮기지 않고 다시 찾는다. */
  readonly refine?: string;
  /** 공고 줄 오른쪽의 마감이다. 오늘 마감이면 `today`가 참이다. */
  readonly deadline?: { readonly text: string; readonly today: boolean };
  /** 고르면 최근 찾은 것에 남길 곳이다. 화면 이름과 모두 보기는 남기지 않는다. */
  readonly place?: RecentPlace;
  /** 지금 보고 있는 화면의 탭이다. 빈 칸 판이 그 줄을 칠하고 `aria-current`로 알린다. */
  readonly current?: boolean;
  /** 앞 검색어의 결과라 고를 수 없는 줄이다. 새 결과가 오기 전에 Enter가 다른 곳으로 데려가지 않게 한다. */
  readonly disabled?: boolean;
}

/** 한 묶음이다. `value`가 묶음 이름이다(Base UI Combobox 묶음 꼴). */
export interface SearchGroup {
  readonly value: string;
  readonly items: readonly SearchOption[];
  /** 묶음 이름 옆 작은 글(`5곳까지`)이다. */
  readonly note?: string;
}

/** 두 글자 넘게 친 판에서 맞는 화면은 세 줄까지만 위에 둔다 — 찾기 결과가 첫 화면에서 밀려나지 않게 한다(#997 안 2). */
export const TYPED_MENU_LIMIT = 3;

/** 띄어쓰기·대소문자·`/`를 지운 비교 열쇠다. 서버의 지역·학교 고르기와 같은 규칙이라 "경남 김해"가 "경남/김해시"에 맞는다. */
export function searchKey(text: string): string {
  return text
    .normalize('NFC')
    .toLocaleLowerCase('ko-KR')
    .replace(/[\s/]+/gu, '');
}

/** 빈 칸 판의 `화면 바로 가기`다. 모든 묶음의 화면 안 탭을 위 메뉴 차례 그대로 한 줄로 잇는다. */
export function menuShortcuts(
  groups: readonly HeadSearchMenuGroup[],
  pathname: string | null = null
): SearchGroup {
  // 지금 화면은 주소가 가장 길게 맞는 탭 하나다 — `/results/others`에서 `/results`(내 공고)까지 칠하지 않는다.
  const current = groups
    .flatMap((group) => group.items)
    .filter(
      (item) => pathname !== null && (pathname === item.url || pathname.startsWith(`${item.url}/`))
    )
    .toSorted((left, right) => right.url.length - left.url.length)[0];
  return {
    value: '화면 바로 가기',
    items: groups.flatMap((group) =>
      group.items.map((item) => ({
        id: `menu:${group.label}:${item.url}`,
        kind: 'menu' as const,
        label: item.title,
        sub: null,
        href: item.url,
        current: item === current
      }))
    )
  };
}

/**
 * 이름에 검색어가 든 화면을 한 묶음(`화면`)으로 모은다. 위 메뉴 이름은 그 화면 첫 탭으로 가며 아래에 `메뉴`, 화면 안 탭은 그 탭이 든 화면을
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
      kind: 'menu',
      label: group.label,
      sub: '메뉴',
      href: first.url
    };
    const tabs = group.items
      .filter((item) => item.title !== group.label)
      .map((item) => ({
        id: `menu:${group.label}:${item.url}`,
        kind: 'menu' as const,
        label: item.title,
        sub: `${group.label} 화면`,
        href: item.url
      }));
    return [head, ...tabs];
  });
  const items = entries.filter((entry) => searchKey(entry.label).includes(key)).slice(0, limit);
  return items.length === 0 ? null : { value: '화면', items };
}

/** 내 사업장 줄에 이름으로 세우는 사업장 수다. 나머지는 `N곳 모두 보기`가 맡는다 — 이름이 긴 사업장이 있어도 판 아래가 한 줄에 든다. */
const BUSINESS_CHIPS = 3;

/** 사업장이 둘 이상이면 빈 칸 판 맨 아래에 사업장마다 그 결과로 가는 줄을 둔다. 하나면 고를 것이 없어 그리지 않는다. */
export function businessGroup(businesses: readonly HeadSearchBusiness[]): SearchGroup | null {
  if (businesses.length < 2) return null;
  return {
    value: `내 사업장 ${businesses.length}곳`,
    items: [
      ...businesses.slice(0, BUSINESS_CHIPS).map((business) => ({
        id: `business:${business.businessId}`,
        kind: 'business' as const,
        label: business.name,
        sub: null,
        href: buildResultsRoute({ businessId: business.businessId })
      })),
      {
        id: 'business:all',
        kind: 'more',
        label: `${businesses.length}곳 모두 보기`,
        sub: null,
        href: buildResultsRoute({ businessId: null })
      }
    ]
  };
}

/** 글에서 검색어와 맞는 첫 조각이다. 띄어쓰기를 무시하지 않고 친 그대로 찾는다 — 못 찾으면 강조 없이 그린다. */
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
