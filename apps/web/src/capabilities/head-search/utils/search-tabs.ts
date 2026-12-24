/**
 * @module 책임: 찾은 결과를 종류로 좁히는 탭 — 어떤 탭을 세우고, 어느 탭을 누를 수 있고, 고른 탭이 비면 어디로 돌아가는지 — 을 정한다(#1326).
 *
 * 이름으로 찾으면 공고는 나올 수 없고 공고번호로 찾으면 공고만 나온다(서버 찾기 규칙). 그래서 `공고` 탭은 늘 비거나 `전체`와 같아 두지 않고,
 * 공고번호로 찾는 동안에는 탭 줄째 세우지 않는다.
 */
import type { SearchGroup, SearchOptionKind } from './search-options';

export type SearchTabKey = 'all' | 'school' | 'firm' | 'area' | 'menu';

export interface SearchTab {
  readonly key: SearchTabKey;
  readonly label: string;
  /** 이 종류의 결과가 없다. 자리는 지키고 누를 수 없게 한다 — 글자를 칠 때마다 탭이 옆으로 밀리지 않고, 눌러서 빈 판이 나오지 않는다. */
  readonly empty: boolean;
}

const TABS: readonly { readonly key: SearchTabKey; readonly label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'school', label: '학교' },
  { key: 'firm', label: '업체' },
  { key: 'area', label: '지역' },
  { key: 'menu', label: '화면' }
];

/** 묶음의 종류는 첫 줄이 말한다. 묶음 하나에는 한 종류만 들고, `모두 보기`는 늘 그 뒤에 선다. */
function kindOf(group: SearchGroup): SearchOptionKind | undefined {
  return group.items[0]?.kind;
}

/** 이름으로 찾을 때 세우는 탭이다. 업체 탭은 업체 화면이 열린 배포에만 있다. */
export function searchTabs(groups: readonly SearchGroup[], firms: boolean): SearchTab[] {
  const kinds = new Set(groups.map(kindOf));
  return TABS.filter((tab) => firms || tab.key !== 'firm').map((tab) => ({
    ...tab,
    empty: tab.key !== 'all' && !kinds.has(tab.key)
  }));
}

/** 고른 탭이다. 검색어가 바뀌어 그 종류가 없어지면 `전체`로 본다. */
export function shownTab(tabs: readonly SearchTab[], picked: SearchTabKey): SearchTabKey {
  return tabs.some((tab) => tab.key === picked && !tab.empty) ? picked : 'all';
}

export function groupsInTab(groups: readonly SearchGroup[], tab: SearchTabKey): SearchGroup[] {
  return groups.filter((group) => tab === 'all' || kindOf(group) === tab);
}
