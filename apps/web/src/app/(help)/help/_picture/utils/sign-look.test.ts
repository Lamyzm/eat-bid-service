import { describe, expect, test } from 'bun:test';

import { articleTexts } from '@/app/(help)/help/_utils/help-article';
import { HELP_SIGNS, SIGN_ARTICLES } from '@/app/(help)/help/_utils/help-signs';
import { signLook } from './sign-look';

const kind = (slug: string) => {
  const sign = HELP_SIGNS.find((item) => item.slug === slug);
  return sign === undefined ? undefined : signLook(sign).kind;
};

describe('글이 뜬 모습', () => {
  test('그림에 그린 누를 단추의 이름이 할 일에도 그대로 적혀 있다', () => {
    const steps = SIGN_ARTICLES.flatMap((article) => {
      const sign = HELP_SIGNS.find(({ slug }) => slug === article.slug);
      const look = sign === undefined ? undefined : signLook(sign);
      if (look?.kind !== 'state' || look.action === null) return [];
      return [{ slug: article.slug, action: look.action, text: articleTexts(article).join(' ') }];
    });
    expect(steps.length).toBeGreaterThan(4);
    expect(steps.filter(({ action, text }) => !text.includes(`**${action}**`))).toEqual([]);
  });

  test('만료가 가까우면 값 옆에 만료일이 붙고, 만료되면 값 자리에 글이 선다', () => {
    expect(kind('value-pass-ending')).toBe('chip');
    expect(kind('value-pass-ended')).toBe('word');
  });
});
