/**
 * @module 책임: 위 머리 메뉴 넷, 내 계정 아래 탭, command palette가 함께 읽는 탐색 항목을 선언한다.
 */
import type { Route } from 'next';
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
}

/** command palette의 group heading과 같은 묶음이다. */
export interface NavGroup {
  readonly label: string;
  readonly items: readonly NavItem[];
}

/**
 * 위 머리 메뉴 넷이다(#281 결정 1: 첫 화면은 결과). 순서와 이름이 메뉴의 정본이다(ui-words).
 *
 * 화면마다 새 주소가 생기기 전까지 각 메뉴는 그 화면이 들어설 옛 주소를 가리킨다 — 결과는 `/today`(#310),
 * 성적은 `/review`(#311), 넣을 공고는 `/work`(#312), 심화 분석은 `/floor`(#313) 자리다. 화면 issue가 주소를 바꾸면
 * 이 줄도 같은 변경에서 바꾼다. 옛 메뉴(오늘·복기·하한선 자리·시장 자리)는 두지 않는다(#305).
 */
export const mainMenu: readonly NavItem[] = [
  { title: '결과', url: '/today', icon: 'sun', shortcut: ['g', 'r'] },
  { title: '넣을 공고', url: '/work', icon: 'post', shortcut: ['g', 'w'] },
  { title: '성적', url: '/review', icon: 'trendingUp', shortcut: ['g', 's'] },
  { title: '심화 분석', url: '/floor', icon: 'dashboard', shortcut: ['g', 'a'] }
];

/**
 * 운영자에게만 보이는 메뉴다. 메뉴 넷 오른쪽 세로 구분선 뒤에 선다(admin-area §4). 운영자인지는 세션이 답하므로 이 목록을 그리는
 * 자리는 세션을 읽는 계정 쪽 leaf다 — 위 머리는 세션을 모른다.
 */
export const operatorMenu: readonly NavItem[] = [{ title: '운영', url: '/admin/customers' }];

/**
 * `운영` 아래 탭이다. 시안은 `고객`·`중복 투찰`·`설정` 셋이지만 주소가 있는 탭만 둔다. 나머지는 그 화면을 만드는 변경이 더한다.
 */
export const adminTabs: readonly NavItem[] = [
  { title: '고객', url: '/admin/customers' },
  { title: '설정', url: '/admin/settings' }
];

/**
 * 내 계정 아래 탭이다. 시안은 `사업장`·`지역·품목 이용권`·`확장 연결` 셋이지만, 주소가 있는 탭만 둔다.
 * 이용권(#316)과 확장 연결(#317)은 그 화면을 만드는 변경이 주소와 함께 이 목록에 더한다.
 */
export const accountTabs: readonly NavItem[] = [
  { title: '사업장', url: '/setup', icon: 'settings' }
];

/** command palette가 쓰는 묶음이다. 머리 메뉴와 내 계정 탭과 같은 항목을 쓴다. */
export const navGroups: readonly NavGroup[] = [
  { label: '메뉴', items: mainMenu },
  { label: '내 계정', items: accountTabs }
];
