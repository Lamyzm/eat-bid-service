/**
 * @module 책임: 위 머리 메뉴, 내 계정 아래 탭, command palette가 함께 읽는 탐색 항목을 선언한다.
 */
import type { Route } from 'next';

import { isCurrentRoute } from '@/routing/current-route';
import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';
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
}

/** 지금 주소에서 그 메뉴가 켜지는가. `exact` 항목은 같은 주소일 때만, 나머지는 그 아래 주소에서도 켜진다. */
export function isCurrentNavItem(pathname: string | null, item: NavItem): boolean {
  return item.exact === true ? pathname === item.url : isCurrentRoute(pathname, item.url);
}

/** 메뉴 묶음 하나다. 운영 틀 command palette의 묶음과 머리 찾기 판의 묶음이 같은 꼴을 쓴다. */
export interface NavGroup {
  readonly label: string;
  readonly items: readonly NavItem[];
  /** 묶음 이름 옆 작은 글이다. */
  readonly note?: string;
}

/**
 * 위 머리 메뉴다. 첫 화면인 홈이 맨 앞이고 메뉴는 셋이다(PDR-0035 결정 1, #1403). 순서와 이름이 메뉴의 정본이다(ui-words). 옛 메뉴(오늘·복기·
 * 하한선 자리·시장 자리·성적·심화 분석)는 두지 않는다. 옛 성적과 심화 분석의 화면 코드는 #1185가 지울 때까지 주소로만
 * 열린다. 고객 화면의 링크는 `결과`의 월간 리포트 하나만 남았고(#1092까지) 나머지는 `routing/retired-screens.test.ts`가 막는다.
 */
export const mainMenu: readonly NavItem[] = [
  { title: '홈', url: DASHBOARD_HOME_PATH, icon: 'home', shortcut: ['g', 'h'] },
  { title: '결과', url: '/results', icon: 'sun', shortcut: ['g', 'r'] },
  { title: '넣을 공고', url: '/work', icon: 'post', shortcut: ['g', 'w'] }
];

/**
 * 운영자에게만 보이는 메뉴다. 위 메뉴 오른쪽 세로 구분선 뒤에 선다(admin-area §4). 운영자인지는 세션이 답하므로 이 목록을 그리는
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
      { title: '업체', url: '/admin/firms', icon: 'store' },
      { title: '자리', url: '/admin/seats', icon: 'mapPin' },
      { title: '값 배정', url: '/admin/value-orders', icon: 'galleryVerticalEnd' },
      { title: '수집', url: '/admin/collection', icon: 'clock' },
      { title: '설정', url: '/admin/settings', icon: 'settings' }
    ]
  }
];

/** 운영 틀에서 사장님 화면으로 돌아가는 자리다. 로그인 뒤 첫 화면과 같은 곳을 연다. */
export const ownerHome: NavItem = {
  title: '사장님 화면',
  url: DASHBOARD_HOME_PATH,
  icon: 'arrowRight'
};

/**
 * 내 계정 아래 주소 탭이다(10-next-batch §10.2, #317). 탭은 `사업장 | 지난 리포트 | 연락·알림` 셋이고, 주소가 생긴 탭만 둔다 — 지난 리포트(#1092)와
 * 연락·알림(#1093)은 그 화면을 만드는 변경이 주소와 함께 `upcomingTabs`에서 이 목록으로 옮긴다. 요금 탭은 요금 방식이 정해질 때까지 두지 않는다
 * (#672 보류, 사장님 2026-12-18). 사업장은 `/account` 그 주소일 때만 켜진다 — 앞부분 일치면 다른 탭에서도 함께 켜진다.
 */
export const accountTabs: readonly NavItem[] = [
  { title: '사업장', url: '/account', icon: 'settings', exact: true }
];

/** 결과 화면 안 탭이다(04-results §4.1). 결과 화면의 탭 줄과 머리 찾기 판이 이 목록 하나를 읽는다. 둘째 이름은 결과 화면의 링크 글과 같다. */
export const resultsTabs: readonly NavItem[] = [
  { title: '내 공고', url: '/results', exact: true },
  { title: '내 지역 최근 30일 낙찰', url: '/results/others' }
];

/**
 * 위 메뉴에는 두지 않고 머리 찾기의 `화면 바로 가기`에만 두는 화면이다. 한 줄 더하면 위 메뉴 묶음 뒤, 내 계정 앞에 나온다. 업체 찾기는 업체 화면
 * 플래그가 켜진 배포에서만 보인다(`HeadSearchGate`, #1005).
 */
const searchOnlyMenu: readonly NavItem[] = [
  { title: '전국 개찰', url: '/openings', icon: 'calendar' },
  { title: '업체 찾기', url: '/firms', icon: 'store' },
  { title: '확장 설치', url: '/help/install', icon: 'download' },
  { title: '도움말', url: '/help', icon: 'help' }
];

/** 화면 안 탭이 있는 메뉴다. 여기 없는 메뉴는 메뉴 이름 한 줄로 묶음에 든다. */
const screenTabs = new Map<Route, readonly NavItem[]>([['/results', resultsTabs]]);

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
 * 나온다(#1326). 묶음 안 줄은 그 화면 안 탭이다. 탭이 없는 화면(홈·넣을 공고)은 화면 안 탭 줄을 그리지 않고 이 묶음에만 그 화면 이름 한 줄을 둔다. 머리 찾기 판이 빈 칸·한 글자에서 이 묶음을 그린다.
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

/** 운영 틀의 command palette 묶음이다. 운영 메뉴 다음에 사장님 화면 메뉴를 둔다. */
export const adminNavGroups: readonly NavGroup[] = [
  ...adminMenu,
  { label: '사장님 화면', items: mainMenu }
];
