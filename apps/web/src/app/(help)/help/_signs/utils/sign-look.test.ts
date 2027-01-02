import { CUSTOMER_STATES } from '@eatbid/state-words';
import { describe, expect, test } from 'bun:test';

import { HELP_SIGNS } from '@/app/(help)/help/_utils/help-signs';
import { signLook } from './sign-look';

describe('글이 뜬 모습', () => {
  test('누를 단추의 글은 상태 사전의 글 그대로다', () => {
    const shown = HELP_SIGNS.flatMap((sign) => {
      const look = signLook(sign);
      if (look.kind !== 'state') return [];
      return [{ drawn: look.action, real: CUSTOMER_STATES[sign.code].actions[0]?.label ?? null }];
    });
    expect(shown.length).toBeGreaterThan(5);
    for (const { drawn, real } of shown) expect(drawn).toBe(real);
  });

  test('만료가 가까우면 값 옆에 만료일이 붙고, 만료되면 값 자리에 글이 선다', () => {
    const kind = (slug: string) => {
      const sign = HELP_SIGNS.find((item) => item.slug === slug);
      return sign === undefined ? undefined : signLook(sign).kind;
    };
    expect(kind('value-pass-ending')).toBe('chip');
    expect(kind('value-pass-ended')).toBe('word');
  });
});
