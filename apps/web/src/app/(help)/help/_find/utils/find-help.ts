/**
 * @module 책임: 찾기 칸에 적은 말로 도움말 글을 고른다(#1713). 화면에 뜬 글을 그대로 적으면 그 답이 맨 앞에 온다. 전화로 불러 주는 대로 적거나 기억나는 만큼만 적어도 찾도록 띄어쓰기와
 * 점을 빼고 견준다.
 */
import { buildHelpArticleRoute, type HelpLinkRoute } from '@/routing/help';

import { HELP_ARTICLES, HELP_SHELVES } from '@/app/(help)/help/_utils/help-shelves';
import { helpSign } from '@/app/(help)/help/_utils/help-signs';

export interface FoundHelp {
  readonly title: string;
  readonly href: HelpLinkRoute;
  /** 옛 사용 설명서에 있는 글이다. */
  readonly old: boolean;
}

interface FindText extends FoundHelp {
  /** 제목과 화면에 뜨는 글이다. 하나와 똑같으면 맨 앞이다. */
  readonly names: readonly string[];
  /** 사람들이 부르는 말이다. */
  readonly words: string;
  /** 본문이다. */
  readonly body: string;
}

function flat(text: string): string {
  return text
    .replace(/\]\([a-z-]+\)/g, '')
    .replace(/[\s.,·*[\]\u00a0]/g, '')
    .toLowerCase();
}

const TEXTS: readonly FindText[] = [
  ...HELP_ARTICLES.map((article): FindText => {
    const sign = helpSign(article.slug);
    const steps = (article.steps ?? []).flatMap(({ title, text }) => [title, text]);
    return {
      title: article.title,
      href: buildHelpArticleRoute(article.slug),
      old: false,
      names: [article.title, ...(sign === undefined ? [] : [sign.title, ...sign.also])].map(flat),
      words: flat(article.words ?? ''),
      body: flat(
        [
          article.lead,
          ...steps,
          ...(article.todo ?? []),
          ...(article.facts ?? []),
          ...(article.extra?.lines ?? [])
        ].join(' ')
      )
    };
  }),
  ...HELP_SHELVES.flatMap(({ name, items }) =>
    items.flatMap(({ title, href, slug }): FindText[] =>
      slug === null
        ? [{ title, href, old: true, names: [flat(title)], words: flat(name), body: '' }]
        : []
    )
  )
];

/** 날짜와 곳 수는 사람마다 다르다. */
const withoutNumbers = (text: string) => text.replace(/[\d-]/g, '');

/** 적은 낱말이 흩어져 있어도 모두 든 글이다. */
function matchEveryWord(typed: string): readonly FindText[] {
  const words = typed.split(/\s+/).map(flat).filter(Boolean);
  if (words.length < 2) return [];
  return TEXTS.filter((text) => {
    const all = [...text.names, text.words, text.body].join(' ');
    return words.every((word) => all.includes(word));
  });
}

function match(query: string, read: (text: string) => string): readonly FindText[] {
  if (query === '') return [];
  const ranks: readonly ((text: FindText) => boolean)[] = [
    ({ names }) => names.some((name) => read(name) === query),
    ({ names }) => names.some((name) => read(name).includes(query)),
    ({ words }) => read(words).includes(query),
    ({ body }) => read(body).includes(query)
  ];
  return [...new Set(ranks.flatMap((fits) => TEXTS.filter(fits)))];
}

/** 이름이 똑같은 글, 이름에 든 글, 부르는 말에 든 글, 본문에 든 글 차례다. 하나도 없으면 숫자를 빼고, 그래도 없으면 낱말마다 찾는다. */
export function findHelp(typed: string): readonly FoundHelp[] {
  const query = flat(typed);
  const found = match(query, (text) => text);
  if (found.length > 0) return found;
  const close = match(withoutNumbers(query), withoutNumbers);
  return close.length > 0 ? close : matchEveryWord(typed);
}
