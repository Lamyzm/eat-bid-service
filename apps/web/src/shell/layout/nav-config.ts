/**
 * @module 책임: 위 머리 메뉴 넷, 내 계정 아래 탭, command palette가 함께 읽는 탐색 항목을 선언한다.
 */
import type { Route } from 'next';

import { isCurrentRoute } from '@/routing/current-route';
import type { Icons } from '@/shared/ui/icons';

/**
 * 탐색 한 항목이다. `url`은 generated route type으로 검사한다 — 아직 없는 화면을 미리 링크하지 않는다.
 * `icon`은 `Icons` registry의 key라서 임의 문자열이 들어오면 typecheck가 막는다(command palette만 쓴다).
 */
export interface NavItem {
  readonly title: string;
  readonly url: Route;
  readonly icon?: keyof typeof Icons;
  readonly shortcut?: [string, string];
  /**
   * 그 주소일 때만 켜진다. 다른 메뉴 주소의 앞부분인 입구(`/admin`)는 앞부분 일치로 두면 모든 운영 화면에서 함께 켜진다(admin-ia spec §1.1).
   */
  readonly exact?: boolean;
  /**
   * 켜짐을 가르는 주소다. 메뉴가 묶음의 첫 탭(`/analysis/today`)을 열어도 묶음 아래 다른 탭(`/analysis`·`/analysis/national`)에서 켜져야 할 때
   * 묶음 주소를 둔다. 없으면 `url`로 가른다.
   */
  readonly section?: Route;
}

/** 지금 주소에서 그 메뉴가 켜지는가. `exact` 항목은 같은 주소일 때만, 나머지는 그 아래 주소에서도 켜진다. */
export function isCurrentNavItem(pathname: string | null, item: NavItem): boolean {
  const at = item.section ?? item.url;
  return item.exact === true ? pathname === at : isCurrentRoute(pathname, at);
}

/** 메뉴 묶음 하나다. 운영 틀 command palette의 묶음과 머리 찾기 판의 묶음이 같은 꼴을 쓴다. */
export interface NavGroup {
  readonly label: string;
  readonly items: readonly NavItem[];
  /** 묶음 이름 옆 작은 글이다. */
  readonly note?: string;
}

/**
 * 위 머리 메뉴 넷이다(#281 결정 1: 첫 화면은 결과). 순서와 이름이 메뉴의 정본이다(ui-words).
 *
 * 화면마다 새 주소가 생기기 전까지 각 메뉴는 그 화면이 들어설 옛 주소를 가리킨다 — 결과는 `/results`(#925, 옛 `/today`는 redirect),
 * 성적은 `/review`(#311), 넣을 공고는 `/work`(#312) 자리다. 심화 분석은 `/analysis`로 옮겼고(#928), 메뉴는 묶음 첫 탭인 오늘 수집을 연다
 * (사장님 12-19, #1142). 화면 issue가 주소를 바꾸면
 * 이 줄도 같은 변경에서 바꾼다. 옛 메뉴(오늘·복기·하한선 자리·시장 자리)는 두지 않는다(#305).
 */
export const mainMenu: readonly NavItem[] = [
  { title: '결과', url: '/results', icon: 'sun', shortcut: ['g', 'r'] },
  { title: '넣을 공고', url: '/work', icon: 'post', shortcut: ['g', 'w'] },
  { title: '성적', url: '/review', icon: 'trendingUp', shortcut: ['g', 's'] },
  {
    title: '심화 분석',
    url: '/analysis/today',
    section: '/analysis',
    icon: 'dashboard',
    shortcut: ['g', 'a']
  }
];

/**
 * 운영자에게만 보이는 메뉴다. 메뉴 넷 오른쪽 세로 구분선 뒤에 선다(admin-area §4). 운영자인지는 세션이 답하므로 이 목록을 그리는
 * 자리는 세션을 읽는 계정 쪽 leaf다 — 위 머리는 세션을 모른다.
 */
export const operatorMenu: readonly NavItem[] = [{ title: '운영', url: '/admin' }];

/**
 * 운영 틀 왼쪽 메뉴의 묶음이다(#475). 시안의 `중복 투찰`과 앞으로 들어올 같은 번호 계정(#473)·성적 비교(#444)·모델 검증(#458)은
 * 주소가 생기는 변경이 묶음 안에 한 줄씩 더한다 — 아직 없는 화면을 미리 링크하지 않는다.
 */
export const adminMenu: readonly NavGroup[] = [
  {
    label: '운영',
    items: [
      { title: '할 일', url: '/admin', icon: 'inbox', exact: true },
      { title: '고객', url: '/admin/customers', icon: 'teams' },
      { title: '값 배정', url: '/admin/value-orders', icon: 'galleryVerticalEnd' },
      { title: '수집', url: '/admin/collection', icon: 'clock' },
      { title: '설정', url: '/admin/settings', icon: 'settings' }
    ]
  }
];

/** 운영 틀에서 사장님 화면으로 돌아가는 자리다. 메뉴 넷의 첫 화면(결과)을 가리킨다. */
export const ownerHome: NavItem = { title: '사장님 화면', url: '/today', icon: 'arrowRight' };

/**
 * 내 계정 아래 주소 탭이다(10-next-batch §10.2, #317). 탭은 `사업장 | 지난 리포트 | 연락·알림` 셋이고, 주소가 생긴 탭만 둔다 — 지난 리포트(#1092)와
 * 연락·알림(#1093)은 그 화면을 만드는 변경이 주소와 함께 `upcomingTabs`에서 이 목록으로 옮긴다. 요금 탭은 요금 방식이 정해질 때까지 두지 않는다
 * (#672 보류, 사장님 2026-12-18). 사업장은 `/account` 그 주소일 때만 켜진다 — 앞부분 일치면 다른 탭에서도 함께 켜진다.
 */
export const accountTabs: readonly NavItem[] = [
  { title: '사업장', url: '/account', icon: 'settings', exact: true }
];

/** 결과 화면 안 탭이다(04-results §4.1). 결과 화면의 탭 줄과 머리 찾기 판이 이 목록 하나를 읽는다. */
export const resultsTabs: readonly NavItem[] = [
  { title: '내 공고', url: '/results', exact: true },
  { title: '내 지역 다른 공고', url: '/results/others' }
];

/**
 * 심화 분석 화면 안 탭이다. 화면의 탭 줄과 머리 찾기 판이 이 목록 하나를 읽는다. 오늘 수집이 첫 탭이고 위 메뉴가 그 탭을 연다(사장님 12-19,
 * #1142). 주소는 그대로다 — `/analysis`는 내 지역이라 지역 링크·지역 상세·옛 하한선 주소 이동이 바뀌지 않는다.
 */
export const analysisTabs: readonly NavItem[] = [
  { title: '오늘 수집', url: '/analysis/today' },
  { title: '내 지역', url: '/analysis', exact: true },
  { title: '전국', url: '/analysis/national' }
];

/** 위 메뉴에는 두지 않고 머리 찾기의 `화면 바로 가기`에만 두는 화면이다. 한 줄 더하면 위 메뉴 묶음 뒤, 내 계정 앞에 나온다. */
const searchOnlyMenu: readonly NavItem[] = [];

/** 화면 안 탭이 있거나 그 줄의 이름을 따로 짓는 메뉴다. 여기 없는 메뉴는 메뉴 이름 한 줄로 묶음에 든다. */
const screenTabs = new Map<Route, readonly NavItem[]>([
  ['/results', resultsTabs],
  ['/review', [{ title: '사업장별 성적', url: '/review' }]],
  ['/analysis/today', analysisTabs]
]);

/** 위 메뉴, 머리 찾기에만 두는 화면, 내 계정 차례로 묶음을 만든다. */
export function groupMenus(
  topMenu: readonly NavItem[],
  searchOnly: readonly NavItem[]
): readonly NavGroup[] {
  return [
    ...[...topMenu, ...searchOnly].map((menu) => ({
      label: menu.title,
      items: screenTabs.get(menu.url) ?? [menu]
    })),
    { label: '내 계정', items: accountTabs }
  ];
}

/**
 * 메뉴 묶음이다(#997 안 1+2, 사장님 12-16). 묶음은 `mainMenu`와 `searchOnlyMenu`에서 만들어, 둘 가운데 한 곳에 한 줄 더하면 머리 찾기 판에도
 * 나온다(#1326). 묶음 안 줄은 그 화면 안 탭이다. 탭이 하나뿐인 화면(넣을 공고·성적)은 화면 안 탭 줄을 그리지 않고 이 묶음에만 그 화면 이름 한 줄을 둔다. 머리 찾기 판이 빈 칸·한 글자에서 이 묶음을 그린다.
 *
 * 주소가 아직 없는 탭(`upcomingTabs`)은 넣지 않는다 — 없는 화면으로 가는 줄을 만들지 않는다. 그 화면을 만드는 변경이 주소와 함께
 * 위 목록에 한 줄 더한다.
 */
export const menuGroups: readonly NavGroup[] = groupMenus(mainMenu, searchOnlyMenu);

/**
 * 메뉴가 늘 때 들어올 탭이다(#997). 주소가 없어 어디에도 그리지 않는다 — 화면을 만드는 issue가 주소를 얻으면 위 묶음으로 옮긴다. 묶음 이름은
 * `menuGroups`의 이름과 같아야 한다(시험이 지킴).
 */
export const upcomingTabs: readonly { readonly group: string; readonly title: string }[] = [
  { group: '성적', title: '월간 리포트' },
  { group: '내 계정', title: '지난 리포트' },
  { group: '내 계정', title: '연락·알림' }
];

/**
 * 운영자에게만 보이는 묶음이다. 판에서는 세션이 운영자라고 답할 때만 그린다. 운영 틀 왼쪽 메뉴와 같은 줄이다. 시안의 `운영자만` 표지는 달지
 * 않는다 — 운영자만 보는 묶음이라 표지가 할 말이 없고, 사용자 화면에 운영자 표지를 섞지 않는다(ui-words 쓰지 않는 말).
 */
export const operatorMenuGroup: NavGroup = {
  label: '운영',
  items: adminMenu.flatMap((group) => group.items)
};

/** 운영 틀의 command palette 묶음이다. 운영 메뉴 다음에 사장님 화면 메뉴 넷을 둔다. */
export const adminNavGroups: readonly NavGroup[] = [
  ...adminMenu,
  { label: '사장님 화면', items: mainMenu }
];
