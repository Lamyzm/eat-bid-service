/**
 * @module 책임: 화면에 뜬 문구를 적으면 맞는 도움말 글을 고른다(#1596). 전화로 불러 주는 대로 적거나 기억나는 만큼만 적어도 찾도록 띄어쓰기와
 * 점을 빼고 견준다.
 */
import { CUSTOMER_STATES, HELP_GUIDE_ANCHORS, type HelpAnchor } from '@eatbid/state-words';

import { HELP_SIGNS, helpTopicTitle, type HelpTopicId } from './help-groups';
import type { HelpArticle } from './help-guide';

export interface HelpSearchText {
  readonly id: HelpTopicId;
  /** 문구와 그 짧은 말이다. 여기서 맞으면 먼저 보인다. */
  readonly key: string;
  /** 글 제목과 단계 글이다. */
  readonly more: string;
}

/** 같은 문구가 자리에 따라 다르게 줄어 보이는 말이다. 사전의 짧은 말로 다 찾지 못하는 것만 적는다. */
const ALIASES: Partial<Record<HelpAnchor, readonly string[]>> = {
  'value-not-offered': ['값 없음', '하한율 88% 공고는 값이 없어요']
};
const INSTALL_WORDS = [
  '확장 추가하기',
  '크롬에 추가',
  'Chrome에 추가',
  '퍼즐',
  '압정',
  '툴바에 고정'
];

function flat(text: string): string {
  return text.replace(/[\s.·*]/g, '').toLowerCase();
}

/** 날짜와 곳 수는 사장님 화면마다 다르다. */
function withoutNumbers(text: string): string {
  return text.replace(/[\d-]/g, '');
}

/** 글마다 하나씩이다. 문구가 있는 글이 앞에 온다. */
export function helpSearchTexts(articles: readonly HelpArticle[]): readonly HelpSearchText[] {
  const signed = HELP_SIGNS.map(({ id, code, sign }): HelpSearchText => {
    const { label } = CUSTOMER_STATES[code];
    const article = articles.find((item) => item.id === id);
    return {
      id,
      key: flat(
        [sign ?? '만료', typeof label === 'string' ? label : '', ...(ALIASES[id] ?? [])].join('')
      ),
      more: flat([article?.title ?? '', ...(article?.steps ?? [])].join(''))
    };
  });
  const signs = new Set<string>(signed.map((item) => item.id));
  const install = HELP_GUIDE_ANCHORS.install;
  return [
    ...signed,
    {
      id: install,
      key: flat([helpTopicTitle(install, articles), ...INSTALL_WORDS].join('')),
      more: ''
    },
    ...articles
      .filter((item) => !signs.has(item.id))
      .map((item) => ({ id: item.id, key: flat(item.title), more: flat(item.steps.join('')) }))
  ];
}

function match(
  texts: readonly HelpSearchText[],
  query: string,
  read: (text: string) => string
): readonly HelpTopicId[] {
  if (query === '') return [];
  const first = texts.filter((item) => read(item.key).includes(query));
  const rest = texts.filter((item) => !first.includes(item) && read(item.more).includes(query));
  return [...first, ...rest].map((item) => item.id);
}

/** 문구에서 맞은 글, 본문에서 맞은 글 순서다. 하나도 없으면 숫자를 빼고 한 번 더 찾는다. */
export function findHelp(texts: readonly HelpSearchText[], typed: string): readonly HelpTopicId[] {
  const query = flat(typed);
  const exact = match(texts, query, (text) => text);
  return exact.length > 0 ? exact : match(texts, withoutNumbers(query), withoutNumbers);
}
