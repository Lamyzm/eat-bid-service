import { describe, expect, it } from 'bun:test';

import { CUSTOMER_STATES, HELP_GUIDE_ANCHORS } from '@eatbid/state-words';

import { HELP_GROUPS } from './help-guide';

const articles = HELP_GROUPS.flatMap((group) => group.articles);
const ids = [
  ...HELP_GROUPS.map((group) => group.id),
  ...articles.map((article) => article.id),
  'contact'
];

describe('도움말 글 목록', () => {
  it('상태 사전에서 도움말이 있는 표지마다 같은 id의 글이 있다', () => {
    const anchors = Object.values(CUSTOMER_STATES).flatMap((state) =>
      state.help === undefined ? [] : [state.help]
    );
    expect(anchors.length).toBeGreaterThan(0);
    for (const anchor of anchors) {
      expect([anchor, articles.some((article) => article.id === anchor)]).toEqual([anchor, true]);
    }
  });

  it('확장 첫 설치 탭과 준비 순서가 가는 표지 아닌 anchor가 화면에 있다', () => {
    for (const anchor of Object.values(HELP_GUIDE_ANCHORS)) {
      expect([anchor, ids.includes(anchor)]).toEqual([anchor, true]);
    }
  });

  it('묶음·글·문의 id가 서로 겹치지 않는다', () => {
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('글 제목은 질문이 아니고 단계는 세 개에서 다섯 개 사이의 해요체 문장이다', () => {
    for (const article of articles) {
      expect([article.id, article.title.endsWith('?')]).toEqual([article.id, false]);
      expect([article.id, article.steps.length >= 3 && article.steps.length <= 5]).toEqual([
        article.id,
        true
      ]);
      for (const step of article.steps) {
        expect([step, step.endsWith('요.')]).toEqual([step, true]);
      }
    }
  });

  it('입금 계좌는 공개 화면에 싣지 않는다', () => {
    const text = articles.flatMap((article) => [article.title, ...article.steps]).join('\n');
    expect(text).not.toMatch(/계좌번호|예금주/);
  });

  it('단계 글의 링크는 이름 붙은 바깥 주소만 가리킨다', () => {
    const keys = articles.flatMap((article) =>
      article.steps.flatMap((step) =>
        [...step.matchAll(/\]\(([a-z]+)\)/g)].map((match) => match[1])
      )
    );
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => key !== 'store' && key !== 'eat')).toEqual([]);
  });

  it('아직 계산 전 글만 문의 줄을 두지 않는다', () => {
    expect(articles.filter((article) => !article.contact).map((article) => article.id)).toEqual([
      'value-not-yet'
    ]);
  });
});
