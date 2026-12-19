import { describe, expect, it } from 'bun:test';

import { CUSTOMER_STATES } from '@eatbid/state-words';

import {
  HELP_CARD_GROUPS,
  HELP_OTHER_ARTICLES,
  HELP_START_STEPS,
  helpArticleSection,
  helpNextStep
} from './help-cards';
import { HELP_ARTICLES } from './help-guide';

const cards = HELP_CARD_GROUPS.flatMap((group) => group.cards);

describe('도움말 찾는 길', () => {
  it('상태 사전에서 도움말이 있는 표지마다 카드가 하나씩 있다', () => {
    const anchors = Object.values(CUSTOMER_STATES).flatMap((state) =>
      state.help === undefined ? [] : [state.help]
    );
    expect(cards.map((card) => card.id).toSorted()).toEqual(anchors.toSorted());
  });

  it('카드 표지 글은 상태 사전의 패널 글과 같다', () => {
    const signs = cards.map((card) => card.sign);
    expect(signs).toContain(CUSTOMER_STATES['value.not-yet'].title as string);
    expect(signs).toContain(CUSTOMER_STATES['value.pass-waiting'].title as string);
    expect(signs).toContain('12-15 만료');
    expect(signs).toContain('사업장 2곳은 확인 중이에요');
  });

  it('값 없음 표지는 이용권 없음과 계산 전 둘뿐이고 옛 말은 화면에 없다', () => {
    const text = [
      ...cards.map((card) => card.sign),
      ...HELP_ARTICLES.flatMap((article) => [article.title, ...article.steps])
    ].join('\n');
    expect(text).not.toContain('이용권 밖');
  });

  it('모든 글이 카드·시작하기 순서·그 밖의 글 가운데 한 길로 닿는다', () => {
    const reachable = new Set<string>([
      ...cards.map((card) => card.id),
      ...HELP_START_STEPS,
      ...HELP_OTHER_ARTICLES
    ]);
    expect(HELP_ARTICLES.filter((article) => !reachable.has(article.id)).map((a) => a.id)).toEqual(
      []
    );
  });

  it('시작하기 단계 글은 몇째 단계인지와 다음 단계를 안다', () => {
    expect(helpArticleSection('value-pass-waiting')).toBe('시작하기 2단계');
    expect(helpNextStep('value-pass-waiting')).toBe('install');
    expect(helpNextStep('open-panel')).toBeNull();
    expect(helpArticleSection('eat-sign-in')).toBe('로그인·계정');
    expect(helpArticleSection('extend')).toBeNull();
  });
});
