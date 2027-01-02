import { describe, expect, test } from 'bun:test';

import { HELP_ARTICLE_SLUGS, isHelpArticleSlug } from '@/routing/help';

import { HELP_ARTICLES, HELP_SHELVES, HELP_TABS, START_ORDER, nextItem } from './help-shelves';

const textsOf = (article: (typeof HELP_ARTICLES)[number]) => [
  article.lead,
  article.before ?? '',
  ...(article.steps ?? []).flatMap(({ title, text }) => [title, text]),
  ...(article.todo ?? []),
  ...(article.facts ?? []),
  ...(article.extra?.lines ?? [])
];

describe('도움말 글 묶음', () => {
  test('주소마다 글이 하나씩 있다', () => {
    expect(HELP_ARTICLES.map(({ slug }) => slug).toSorted()).toEqual(HELP_ARTICLE_SLUGS.toSorted());
  });

  test('글 속의 링크는 모두 있는 글을 가리킨다', () => {
    const linked = HELP_ARTICLES.flatMap(textsOf).flatMap((text) =>
      [...text.matchAll(/\]\(([^)]+)\)/g)].map(([, slug]) => slug ?? '')
    );
    expect(linked.length).toBeGreaterThan(0);
    expect(linked.filter((slug) => !isHelpArticleSlug(slug))).toEqual([]);
  });

  test('방금 읽은 글이 숨은 채 남아도 차례가 다른 글로 가지 않게 자리 이름이 겹치지 않는다', () => {
    const ids = HELP_ARTICLES.flatMap(({ steps = [], extra }) => [
      ...steps.map(({ id }) => id),
      ...(extra === undefined ? [] : [extra.id])
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('탭은 다섯이고 빈 묶음이 없다', () => {
    expect(HELP_TABS.map(({ name }) => name)).toEqual([
      '처음 시작하기',
      '값 넣기',
      '화면 보는 법',
      '이용권과 계정',
      '문제 해결'
    ]);
    expect(HELP_SHELVES.every(({ items }) => items.length > 0)).toBe(true);
  });

  test('처음 쓰는 차례는 로그인에서 값 넣기까지 이어진다', () => {
    const walked = [START_ORDER[0]?.title ?? ''];
    for (const { slug } of START_ORDER.slice(0, -1)) walked.push(nextItem(slug ?? '')?.title ?? '');
    expect(walked).toEqual(START_ORDER.map(({ title }) => title));
    expect(walked.at(-1)).toBe('eaT에서 값 넣기');
  });

  test('문제 해결 글은 다음 글로 잇지 않는다', () => {
    expect(nextItem('value-not-yet')).toBeNull();
  });
});
