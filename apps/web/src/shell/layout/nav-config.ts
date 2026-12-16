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
}

/** 지금 주소에서 그 메뉴가 켜지는가. `exact` 항목은 같은 주소일 때만, 나머지는 그 아래 주소에서도 켜진다. */
export function isCurrentNavItem(pathname: string | null, item: NavItem): boolean {
  return item.exact === true ? pathname === item.url : isCurrentRoute(pathname, item.url);
}

/** command palette의 group heading과 같은 묶음이다. */
export interface NavGroup {
  readonly label: string;
  readonly items: readonly NavItem[];
}

/**
 * 위 머리 메뉴 넷이다(#281 결정 1: 첫 화면은 결과). 순서와 이름이 메뉴의 정본이다(ui-words).
 *
 * 화면마다 새 주소가 생기기 전까지 각 메뉴는 그 화면이 들어설 옛 주소를 가리킨다 — 결과는 `/results`(#925, 옛 `/today`는 redirect),
 * 성적은 `/review`(#311), 넣을 공고는 `/work`(#312) 자리다. 심화 분석은 `/analysis`로 옮겼다(#928). 화면 issue가 주소를 바꾸면
 * 이 줄도 같은 변경에서 바꾼다. 옛 메뉴(오늘·복기·하한선 자리·시장 자리)는 두지 않는다(#305).
 */
export const mainMenu: readonly NavItem[] = [
  { title: '결과', url: '/results', icon: 'sun', shortcut: ['g', 'r'] },
  { title: '넣을 공고', url: '/work', icon: 'post', shortcut: ['g', 'w'] },
  { title: '성적', url: '/review', icon: 'trendingUp', shortcut: ['g', 's'] },
  { title: '심화 분석', url: '/analysis', icon: 'dashboard', shortcut: ['g', 'a'] }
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
      { title: '수집', url: '/admin/collection', icon: 'clock' },
      { title: '설정', url: '/admin/settings', icon: 'settings' }
    ]
  }
];

/** 운영 틀에서 사장님 화면으로 돌아가는 자리다. 메뉴 넷의 첫 화면(결과)을 가리킨다. */
export const ownerHome: NavItem = { title: '사장님 화면', url: '/today', icon: 'arrowRight' };

/**
 * 내 계정 아래 탭이다. 시안은 `사업장`·`지역·품목 이용권`·`확장 연결` 셋이지만, 주소가 있는 탭만 둔다.
 * 이용권(#316)과 확장 연결(#317)은 그 화면을 만드는 변경이 주소와 함께 이 목록에 더한다.
 */
export const accountTabs: readonly NavItem[] = [
  { title: '사업장', url: '/setup', icon: 'settings' }
];

/** 머리 찾기 판이 빈 칸·한 글자에서 그리는 메뉴 묶음이다(#938). 머리 메뉴와 내 계정 탭과 같은 항목을 쓴다. */
export const navGroups: readonly NavGroup[] = [
  { label: '메뉴', items: mainMenu },
  { label: '내 계정', items: accountTabs }
];

/** 운영 틀의 command palette 묶음이다. 운영 메뉴 다음에 사장님 화면 메뉴 넷을 둔다. */
export const adminNavGroups: readonly NavGroup[] = [
  ...adminMenu,
  { label: '사장님 화면', items: mainMenu }
];
