/**
 * @module 책임: 친 글과 서버 찾기 상태로 찾기 판 한 장을 정한다(#1326) — 빈 칸(최근 찾은 것·화면 바로 가기·내 사업장), 찾은 결과와 탭, 결과가
 * 없을 때의 까닭과 다음 할 일. 업체 화면이 열렸으면(#1005) 칸 이름과 안내 글에 업체를 더한다.
 */
import {
  HEAD_SEARCH_BID_NUMBER_MIN_DIGITS,
  type HeadSearchV1Response
} from '@eatbid/contracts/api/v1/search';
import { customerStateCopy } from '@eatbid/state-words';

import type { RecentPlace } from './recent-place';
import { recentGroup, resultGroups } from './result-groups';
import {
  businessGroup,
  matchMenus,
  menuShortcuts,
  TYPED_MENU_LIMIT,
  type HeadSearchBusiness,
  type HeadSearchMenuGroup,
  type SearchGroup,
  type SearchOption
} from './search-options';
import {
  groupsInTab,
  searchTabs,
  shownTab,
  type SearchTab,
  type SearchTabKey
} from './search-tabs';

/** 서버 찾기 상태다. 두 글자 아래는 서버를 부르지 않는다(`short`). */
export type HeadSearchState =
  | { readonly kind: 'short' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'found'; readonly response: HeadSearchV1Response; readonly stale: boolean };

/** 빈 칸이다. 최근 찾은 것이 없으면(`null`) 판이 찾는 법을 대신 보인다. */
export interface HomeView {
  readonly kind: 'home';
  readonly recent: SearchGroup | null;
  readonly menu: SearchGroup;
  readonly businesses: SearchGroup | null;
}

/** 친 글로 찾은 결과다. `tabs`가 비면 탭 줄을 세우지 않는다. */
export interface ResultsView {
  readonly kind: 'results';
  readonly tabs: readonly SearchTab[];
  readonly tab: SearchTabKey;
  readonly groups: readonly SearchGroup[];
  /** 묶음 아래 안내 한 줄이다(한 글자·실패). */
  readonly tip: string | null;
  readonly status: string | null;
}

/** 맞는 것이 없다. 까닭(`title`·`detail`)과 바로 누를 다음 일(`actions`)을 둔다. */
export interface NoneView {
  readonly kind: 'none';
  readonly tabs: readonly SearchTab[];
  readonly tab: SearchTabKey;
  readonly title: string;
  readonly detail: string;
  /** 없으면(`null`) 어느 줄도 미리 고르지 않는다 — 번호를 치는 중의 Enter가 최근 찾은 곳으로 데려가지 않게 한다. */
  readonly actions: SearchGroup | null;
  readonly recent: SearchGroup | null;
}

export type PanelView = HomeView | ResultsView | NoneView;

export interface PanelInput {
  readonly text: string;
  readonly search: HeadSearchState;
  readonly menus: readonly HeadSearchMenuGroup[];
  readonly businesses?: readonly HeadSearchBusiness[];
  readonly recent?: readonly RecentPlace[];
  /** 업체 화면 플래그다(#1005). */
  readonly firms?: boolean;
  readonly tab?: SearchTabKey;
  /** 지금 주소다. 빈 칸에서 지금 화면을 칠한다. */
  readonly pathname?: string | null;
}

/** 판의 이름이자 판 안 칸의 이름과 안내 글이다. 업체는 업체 화면 플래그가 켜졌을 때만 더한다(#1005, ADR 0099 결정 7). */
export function searchPlaceholder(firms: boolean): string {
  return firms ? '학교·업체·지역·공고번호 찾기' : '학교·지역·공고번호 찾기';
}

/** 위 머리의 닫힌 칸에 적는 글이다. 폭 200에 드는 만큼만 적는다. */
export function closedFieldText(firms: boolean): string {
  return firms ? '학교·업체·공고번호 찾기' : '학교·지역·공고번호 찾기';
}

export const SEARCHING_STATUS = '찾는 중이에요.';
export const FAILED_STATUS = customerStateCopy('cell.read-failed', { subject: '검색 결과' }).title;

export function oneCharTip(firms: boolean): string {
  return firms ? '학교·업체·지역은 두 글자부터 찾아요.' : '학교·지역은 두 글자부터 찾아요.';
}

/** 결과가 없는 판에 함께 두는 최근 찾은 것의 수다. 까닭과 할 일이 위에 서므로 빈 칸보다 하나 적다. */
const RECENT_BELOW_NONE = 4;

const OPEN_WORK: SearchOption = {
  id: 'action:work',
  kind: 'action',
  label: '넣을 공고 보기',
  sub: null,
  href: '/work'
};

/** 공고번호 꼴(`E261215-123456-0`·`123456`)이면 숫자 수, 아니면 null이다. 서버가 번호로 찾는 꼴과 같다. */
function bidNumberDigits(typed: string): number | null {
  const key = typed.replace(/\s+/gu, '');
  if (!/^E?[\d-]+$/iu.test(key)) return null;
  const digits = key.replace(/\D/gu, '').length;
  return digits === 0 ? null : digits;
}

type NoneCopy = Pick<NoneView, 'title' | 'detail' | 'actions'>;

function shortNumberCopy(): NoneCopy {
  return {
    title: '공고번호는 여섯 자리부터 찾아요',
    detail: '예를 들어 E261223-123456-0이면 가운데 123456을 넣어요.',
    actions: null
  };
}

function noNoticeCopy(typed: string): NoneCopy {
  return {
    title: `‘${typed}’ 공고가 없어요`,
    detail: '지금 넣을 수 있는 공고만 나와요. 마감한 공고는 학교 이름으로 찾아 주세요.',
    actions: { value: '다음 할 일', items: [OPEN_WORK] }
  };
}

/** 이름 전체로 못 찾으면 앞 두 글자로 다시 찾게 한다. 붙여 쓴 긴 이름이나 끝이 틀린 이름이 이 한 번으로 걸린다. */
function noNameCopy(typed: string): NoneCopy {
  const letters = [...typed.replace(/\s+/gu, '')];
  const head = letters.slice(0, 2).join('');
  const shorter: SearchOption[] =
    letters.length <= 2
      ? []
      : [
          {
            id: 'action:refine',
            kind: 'action',
            label: `‘${head}’만 찾기`,
            sub: null,
            href: null,
            refine: head
          }
        ];
  return {
    title: `‘${typed}’ 검색 결과가 없어요`,
    detail:
      shorter.length === 0 ? '이름이 맞는지 확인해 주세요.' : '이름을 짧게 줄이면 더 많이 나와요.',
    actions: { value: '다음 할 일', items: [...shorter, OPEN_WORK] }
  };
}

/** 첫 답을 기다리는 자리다. 이 줄이 첫 결과의 자리를 지켜, 답이 오면 첫 결과가 바로 골라진 채로 선다. */
const WAITING: SearchGroup = {
  value: SEARCHING_STATUS,
  items: [
    {
      id: 'waiting',
      kind: 'waiting',
      label: SEARCHING_STATUS,
      sub: null,
      href: null,
      disabled: true
    }
  ]
};

export function panelView({
  text,
  search,
  menus,
  businesses = [],
  recent = [],
  firms = false,
  tab: picked = 'all',
  pathname = null
}: PanelInput): PanelView {
  const typed = text.trim();
  if (typed === '')
    return {
      kind: 'home',
      recent: recentGroup(recent, firms),
      menu: menuShortcuts(menus, pathname),
      businesses: businessGroup(businesses)
    };

  const digits = bidNumberDigits(typed);
  const byNumber = digits !== null && digits >= HEAD_SEARCH_BID_NUMBER_MIN_DIGITS;
  const menu = matchMenus(menus, typed, search.kind === 'short' ? undefined : TYPED_MENU_LIMIT);
  const menuGroups = menu === null ? [] : [menu];

  const results = (
    found: readonly SearchGroup[],
    tip: string | null = null,
    status: string | null = null
  ): ResultsView => {
    const tabs = byNumber ? [] : searchTabs(found, firms);
    const tab = shownTab(tabs, picked);
    return { kind: 'results', tabs, tab, groups: groupsInTab(found, tab), tip, status };
  };
  const none = (copy: NoneCopy): NoneView => ({
    kind: 'none',
    tabs: byNumber ? [] : searchTabs([], firms),
    tab: 'all',
    ...copy,
    recent: recentGroup(recent, firms, RECENT_BELOW_NONE)
  });

  if (search.kind === 'short')
    return digits !== null && menu === null
      ? none(shortNumberCopy())
      : results(menuGroups, oneCharTip(firms));
  if (search.kind === 'searching') return results([...menuGroups, WAITING], null, SEARCHING_STATUS);
  if (search.kind === 'failed') return results(menuGroups, FAILED_STATUS, FAILED_STATUS);

  // 앞 검색어의 결과는 자리를 지키되 고를 수 없게 한다. 글자마다 줄이 사라졌다 나타나지 않고, Enter가 앞 결과로 데려가지 않는다.
  const answered = resultGroups(search.response, typed).map((group) =>
    search.stale
      ? { ...group, items: group.items.map((item) => ({ ...item, disabled: true })) }
      : group
  );
  const groups = [...menuGroups, ...answered];
  if (search.stale)
    return results(groups.length === 0 ? [WAITING] : groups, null, SEARCHING_STATUS);
  if (groups.length > 0) return results(groups);
  if (digits === null) return none(noNameCopy(typed));
  return none(byNumber ? noNoticeCopy(typed) : shortNumberCopy());
}

/** 판에 서는 묶음을 보이는 차례로 잇는다. 방향키가 이 차례로 오간다. */
export function groupsOf(view: PanelView): readonly SearchGroup[] {
  switch (view.kind) {
    case 'home':
      return [view.recent, view.menu, view.businesses].filter((group) => group !== null);
    case 'results':
      return view.groups;
    case 'none':
      return [view.actions, view.recent].filter((group) => group !== null);
  }
}

/**
 * 찾을 글이다. 한글을 치는 도중의 끝 낱자(`김ㅎ`의 `ㅎ`)는 뺀다 — 그대로 찾으면 다음 글자를 칠 때마다 `검색 결과가 없어요`가 잠깐 보인다.
 */
export function searchTerm(typed: string): string {
  return typed.replace(/[ㄱ-ㅎㅏ-ㅣ]+$/u, '');
}

/** 첫 줄을 미리 고를지다. 미리 고른 줄은 Enter 한 번에 열리므로 친 글로 찾은 줄이나 다시 찾기가 있을 때만 고른다. */
export function picksFirst(view: PanelView): boolean {
  return (
    view.kind === 'results' ||
    (view.kind === 'none' && view.actions?.items[0]?.refine !== undefined)
  );
}

/** 결과가 나왔다는 말이다. `모두 보기`는 결과가 아니라 다른 화면으로 가는 줄이라 세지 않는다. */
function shownCount(groups: readonly SearchGroup[]): string | null {
  const count = groups
    .flatMap((group) => group.items)
    .filter((item) => item.kind !== 'more').length;
  return count === 0 ? null : `검색 결과 ${count}개가 보여요.`;
}

/** 화면 낭독기에 읽어 주는 상태 한 줄이다. */
export function statusOf(view: PanelView): string | null {
  switch (view.kind) {
    case 'home':
      return null;
    case 'results':
      return view.status ?? shownCount(view.groups);
    case 'none':
      return view.title;
  }
}
