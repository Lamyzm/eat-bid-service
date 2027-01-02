/**
 * @module 책임: 도움말 글을 묶음으로 나눈 차례를 소유한다(#1713). 위쪽 탭, 왼쪽 글 목록, 첫 화면의 전체 도움말, 좁은 창의 목록, 다음 글이 모두 이 표 하나를 읽는다.
 */
import {
  HELP_PATH,
  HELP_TROUBLE_PATH,
  OLD_GUIDE_STEPS,
  buildHelpArticleRoute,
  buildOldGuideRoute,
  type HelpArticleSlug,
  type HelpLinkRoute
} from '@/routing/help';

import type { HelpArticle } from './help-article';
import { HELP_SIGN_GROUPS, SIGN_ARTICLES } from './help-signs';
import { PASS_ARTICLES } from './pass-articles';
import { START_ARTICLES } from './start-articles';
import { VALUE_ARTICLES } from './value-articles';

export interface ShelfItem {
  readonly title: string;
  readonly href: HelpLinkRoute;
  /** 옛 사용 설명서에 있는 글이면 null이다. */
  readonly slug: HelpArticleSlug | null;
}

export interface Shelf {
  readonly id: string;
  readonly name: string;
  readonly items: readonly ShelfItem[];
}

export const HELP_ARTICLES: readonly HelpArticle[] = [
  ...START_ARTICLES,
  ...VALUE_ARTICLES,
  ...PASS_ARTICLES,
  ...SIGN_ARTICLES
];

export function helpArticle(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((article) => article.slug === slug);
}

const here = ({ slug, title }: HelpArticle): ShelfItem => ({
  slug,
  title,
  href: buildHelpArticleRoute(slug)
});
const inOldGuide = (title: string, step: keyof typeof OLD_GUIDE_STEPS): ShelfItem => ({
  slug: null,
  title,
  href: buildOldGuideRoute(OLD_GUIDE_STEPS[step])
});

const [fillAmount, ...otherValueArticles] = VALUE_ARTICLES;

export const HELP_SHELVES: readonly Shelf[] = [
  { id: 'start', name: '처음 시작하기', items: START_ARTICLES.map(here) },
  {
    id: 'values',
    name: '값 넣기',
    items: [
      ...(fillAmount === undefined ? [] : [here(fillAmount)]),
      inOldGuide('eatbid에서 고른 공고를 eaT에서 열기', 'openInEat'),
      ...otherValueArticles.map(here)
    ]
  },
  {
    id: 'screens',
    name: '화면 보는 법',
    items: [
      inOldGuide('홈', 'home'),
      inOldGuide('넣을 공고', 'work'),
      inOldGuide('공고 상세', 'auction'),
      inOldGuide('결과', 'results')
    ]
  },
  { id: 'passes', name: '이용권과 계정', items: PASS_ARTICLES.map(here) }
];

export const TROUBLE_SHELF: Shelf = {
  id: 'trouble',
  name: '문제 해결',
  items: SIGN_ARTICLES.map(here)
};

export const ALL_SHELVES: readonly Shelf[] = [...HELP_SHELVES, TROUBLE_SHELF];

export interface HelpTab {
  readonly id: string;
  readonly name: string;
  readonly href: HelpLinkRoute;
}

/** 탭을 누르면 그 묶음의 첫 글이 열린다. `문제 해결`만 뜬 글을 모두 모은 화면이 있다. */
export const HELP_TABS: readonly HelpTab[] = [
  ...HELP_SHELVES.flatMap(({ id, name, items: [first] }) =>
    first === undefined ? [] : [{ id, name, href: first.href }]
  ),
  { id: TROUBLE_SHELF.id, name: TROUBLE_SHELF.name, href: HELP_TROUBLE_PATH }
];

const has =
  (slug: string) =>
  ({ items }: Shelf) =>
    items.some((item) => item.slug === slug);

/** 글이 든 묶음이다. 모든 글은 묶음 하나에 들어 있다(시험이 지킨다). */
export function shelfOf(slug: HelpArticleSlug): Shelf {
  const shelf = ALL_SHELVES.find(has(slug));
  if (shelf === undefined) throw new Error(`도움말 글 ${slug}이 어느 묶음에도 없다`);
  return shelf;
}

/** 지금 주소의 묶음이다. 첫 화면, 없는 글, 아직 모르는 주소면 null이다. */
export function shelfOfPath(pathname: string | null): Shelf | null {
  if (pathname === HELP_TROUBLE_PATH) return TROUBLE_SHELF;
  const slug = pathname?.startsWith(`${HELP_PATH}/`) ? pathname.slice(HELP_PATH.length + 1) : null;
  return slug === null ? null : (ALL_SHELVES.find(has(slug)) ?? null);
}

export interface Siblings {
  readonly name: string;
  readonly items: readonly ShelfItem[];
  /** 여기 없는 같은 묶음의 글을 모은 화면이다. */
  readonly more: typeof HELP_TROUBLE_PATH | null;
}

/** 글 옆에 세울 글 목록이다. `문제 해결`은 글이 많아 같은 갈래만 세우고, 나머지는 모아 둔 화면으로 잇는다. */
export function siblingsOf(slug: HelpArticleSlug): Siblings {
  const shelf = shelfOf(slug);
  const { name, items } = shelf;
  const group = HELP_SIGN_GROUPS.find(({ signs }) => signs.some((sign) => sign.slug === slug));
  // 이용권을 처음 받는 글은 뜬 글의 답이면서 `처음 시작하기`의 글이다. 묶음이 먼저다.
  if (group === undefined || shelf !== TROUBLE_SHELF) return { name, items, more: null };
  return {
    name: group.title,
    items: items.filter((item) => group.signs.some((sign) => sign.slug === item.slug)),
    more: HELP_TROUBLE_PATH
  };
}

/** 처음 쓰는 차례 네 단계다. 마지막은 `값 넣기` 묶음의 첫 글이다. */
export const START_ORDER: readonly ShelfItem[] = [
  ...START_ARTICLES,
  ...(fillAmount === undefined ? [] : [fillAmount])
].map(here);

/** 글 끝에서 이어 볼 글이다. 처음 쓰는 차례가 먼저이고, 그 밖에는 같은 묶음의 다음 글이다. 문제 해결 글은 하나로 끝난다. */
export function nextItem(slug: HelpArticleSlug): ShelfItem | null {
  const shelf = shelfOf(slug);
  if (shelf === TROUBLE_SHELF) return null;
  for (const items of [START_ORDER, shelf.items]) {
    const at = items.findIndex((item) => item.slug === slug);
    const next = at === -1 ? undefined : items[at + 1];
    if (next !== undefined) return next;
  }
  return null;
}
