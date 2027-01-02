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
  /** 본문의 글 조각이다. 이어 붙이면 앞 글의 끝과 다음 글의 처음이 만나 없는 낱말이 생긴다. */
  readonly body: readonly string[];
}

/** 도움말이 쓰는 말과 뜻이 같은데 다르게 적는 말이다. 글과 적은 말을 모두 같은 말로 바꿔 견준다. */
const SAME: readonly (readonly [said: RegExp, ours: string])[] = [
  [/핸드폰|스마트폰/g, '휴대폰'],
  [/버튼/g, '단추'],
  [/보임/g, '보여요'],
  [/나옴/g, '나와요'],
  [/들어감/g, '들어가요'],
  [/(?<=^|안)됨|되요/g, '돼요']
];

function flat(text: string): string {
  const plain = text
    .replace(/\]\([a-z-]+\)/g, '')
    .replace(/[\s.,?!·*[\]\u00a0]/g, '')
    .toLowerCase();
  return SAME.reduce((kept, [said, ours]) => kept.replace(said, ours), plain);
}

const TEXTS: readonly FindText[] = [
  ...HELP_ARTICLES.map((article): FindText => {
    const sign = helpSign(article.slug);
    return {
      title: article.title,
      href: buildHelpArticleRoute(article.slug),
      names: [article.title, ...(sign === undefined ? [] : [sign.title, ...sign.also])].map(flat),
      words: flat(article.words ?? ''),
      body: articleTexts(article).map(flat)
    };
  }),
  ...HELP_SHELVES.flatMap(({ name, items }) =>
    items.flatMap(({ title, href, slug }): FindText[] =>
      slug === null ? [{ title, href, names: [flat(title)], words: flat(name), body: [] }] : []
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

/** 낱말 끝의 조사와 말끝이다. 남는 앞부분이 한 글자면 뜻을 잃으므로 떼지 않는다. `값`만은 도움말이 가장 많이 답하는 말이라 뗀다. `해지`의 `해`는 말끝이 아니다. */
const ENDING = /(?<=..|^값)(?:이|가|을|를|은|는|의|도|에|에서|로|으로|려면|[하할했].*|해(?!지).*)$/;

/** 무엇을 묻는지 말하는 낱말이다. 한 글자는 어느 글에나 있고, `안 보여요` 같은 증상은 묻는 일이 달라도 같다. */
const isTopic = (stem: string) => (stem.length > 1 || stem === '값') && !stem.endsWith('요');

/** 조사와 말끝을 떼고 낱말마다 찾는다. 본문의 증상은 묻는 낱말과 한 조각에 있을 때만 맞는 것으로 본다. 모두 든 글이 본문에서만 맞았고 묻는 낱말이 제목이나 부르는 말에 든 글이 따로 있으면 그 글을 낸다. 그러지 않으면 `사업장 등록이 안 돼요`에 로그인 글 하나만 나온다. 이도 저도 없으면 묻는 낱말이 하나라도 제목이나 부르는 말에 든 글을 낸다. */
function matchWords(typed: string): readonly FindText[] {
  const stems = wordsOf(typed).map((word) => word.replace(ENDING, ''));
  if (stems.length === 0) return [];
  const topics = stems.filter(isTopic);
  const inBody = ({ body }: FindText, stem: string) =>
    body.some(
      (line) =>
        line.includes(stem) && (isTopic(stem) || topics.some((topic) => line.includes(topic)))
    );
  const every = TEXTS.filter((text) =>
    stems.every((stem) => isAbout(text, stem) || inBody(text, stem))
  );
  const asked =
    topics.length === 0
      ? []
      : TEXTS.filter((text) => topics.every((topic) => isAbout(text, topic)));
  const found = asked.length === 0 || every.some((text) => asked.includes(text)) ? every : asked;
  if (found.length > 0) return closestFirst(found, stems);
  const some = TEXTS.filter((text) => topics.some((topic) => isAbout(text, topic)));
  return closestFirst(some, stems);
}

function match(query: string, read: (text: string) => string): readonly FindText[] {
  if (query === '') return [];
  const ranks: readonly ((text: FindText) => boolean)[] = [
    ({ names }) => names.some((name) => read(name) === query),
    ({ names }) => names.some((name) => read(name).includes(query)),
    ({ words }) => read(words).includes(query),
    ({ body }) => body.some((line) => read(line).includes(query))
  ];
  return [...new Set(ranks.flatMap((fits) => TEXTS.filter(fits)))];
}

/** 이름이 똑같은 글, 이름에 든 글, 부르는 말에 든 글, 본문에 든 글 차례다. 하나도 없으면 숫자를 빼고, 그래도 없으면 낱말마다 나누어 더 찾는다. */
export function findHelp(typed: string): readonly FoundHelp[] {
  const query = flat(typed);
  const found = match(query, (text) => text);
  if (found.length > 0) return found;
  const bare = withoutNumbers(query);
  // `5번`에서 남는 `번` 하나로 찾으면 관계없는 글이 쏟아진다.
  const close = bare.length > 1 ? match(bare, withoutNumbers) : [];
  return close.length > 0 ? close : matchWords(typed);
}
