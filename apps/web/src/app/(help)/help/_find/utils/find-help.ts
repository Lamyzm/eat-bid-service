/**
 * @module 책임: 찾기 칸에 적은 말로 도움말 글을 고른다(#1713). 화면에 뜬 글을 그대로 적으면 그 답이 맨 앞에 온다. 전화로 불러 주는 대로 적거나 기억나는 만큼만 적어도 찾도록 띄어쓰기와
 * 문장 부호를 빼고 견준다.
 */
import { buildHelpArticleRoute, type HelpLinkRoute } from '@/routing/help';

import { articleTexts } from '@/app/(help)/help/_utils/help-article';
import { HELP_ARTICLES, HELP_SHELVES } from '@/app/(help)/help/_utils/help-shelves';
import { helpSign } from '@/app/(help)/help/_utils/help-signs';

export interface FoundHelp {
  readonly title: string;
  readonly href: HelpLinkRoute;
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
    .replace(/[\s.,?!·*[\]\u00a0]/g, '')
    .replaceAll('되요', '돼요')
    .toLowerCase();
}

const TEXTS: readonly FindText[] = [
  ...HELP_ARTICLES.map((article): FindText => {
    const sign = helpSign(article.slug);
    return {
      title: article.title,
      href: buildHelpArticleRoute(article.slug),
      names: [article.title, ...(sign === undefined ? [] : [sign.title, ...sign.also])].map(flat),
      words: flat(article.words ?? ''),
      body: flat(articleTexts(article).join(' '))
    };
  }),
  ...HELP_SHELVES.flatMap(({ name, items }) =>
    items.flatMap(({ title, href, slug }): FindText[] =>
      slug === null ? [{ title, href, names: [flat(title)], words: flat(name), body: '' }] : []
    )
  )
];

/** 날짜와 곳 수는 사람마다 다르다. */
const withoutNumbers = (text: string) => text.replace(/[\d-]/g, '');

const wordsOf = (typed: string) => typed.split(/\s+/).map(flat).filter(Boolean);
const inNames = ({ names }: FindText, word: string) => names.some((name) => name.includes(word));
/** 본문은 어느 글에나 나오는 말이 많다. 일부만 맞아도 낼 때는 제목과 부르는 말만 본다. */
const isAbout = (text: FindText, word: string) => inNames(text, word) || text.words.includes(word);

/** 낱말이 많이 든 글, 그 가운데 제목에 많이 든 글부터다. */
function closestFirst(texts: readonly FindText[], words: readonly string[]) {
  const count = (text: FindText, holds: typeof isAbout) =>
    words.filter((word) => holds(text, word)).length;
  return texts.toSorted(
    (a, b) => count(b, isAbout) - count(a, isAbout) || count(b, inNames) - count(a, inNames)
  );
}

/** 적은 낱말이 흩어져 있어도 모두 든 글이다. */
function matchEveryWord(typed: string): readonly FindText[] {
  const words = wordsOf(typed);
  if (words.length < 2) return [];
  const every = TEXTS.filter((text) =>
    words.every((word) => isAbout(text, word) || text.body.includes(word))
  );
  return closestFirst(every, words);
}

/** 낱말 끝의 조사와 말끝이다. 잘못 떼어도 남은 앞부분은 원래 낱말이 든 글에 그대로 들어 있어 놓치는 글은 없다. */
const ENDING = /(?<=..)(?:이|가|을|를|은|는|의|도|에|에서|로|으로|려면|[하해할했].*)$/;

/** 조사와 말끝을 떼고 찾는다. 모두 든 글이 없으면 일부만 든 글이라도 낸다. `안 보여요` 같은 증상만 같은 글은 묻는 일이 달라 뺀다. */
function matchStems(typed: string): readonly FindText[] {
  const stems = wordsOf(typed)
    .map((word) => word.replace(ENDING, ''))
    .filter((stem) => stem.length > 1);
  const topics = stems.filter((stem) => !stem.endsWith('요'));
  const some = TEXTS.filter((text) => topics.some((topic) => isAbout(text, topic)));
  const every = some.filter((text) => stems.every((stem) => isAbout(text, stem)));
  return closestFirst(every.length > 0 ? every : some, stems);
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

/** 이름이 똑같은 글, 이름에 든 글, 부르는 말에 든 글, 본문에 든 글 차례다. 하나도 없으면 숫자를 빼고, 낱말마다 나누고, 조사를 떼어 가며 차례로 더 찾는다. */
export function findHelp(typed: string): readonly FoundHelp[] {
  const query = flat(typed);
  const found = match(query, (text) => text);
  if (found.length > 0) return found;
  const close = match(withoutNumbers(query), withoutNumbers);
  if (close.length > 0) return close;
  const every = matchEveryWord(typed);
  return every.length > 0 ? every : matchStems(typed);
}
