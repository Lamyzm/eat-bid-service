import { describe, expect, it } from 'bun:test';

import { CUSTOMER_STATES } from '@eatbid/state-words';

import { HELP_SIGNS } from './help-groups';
import { helpLook } from './help-look';

const lookOf = (id: string) => {
  const sign = HELP_SIGNS.find((item) => item.id === id);
  if (sign === undefined) throw new Error(`문구 ${id}가 없다`);
  return helpLook(sign);
};

describe('문구가 뜬 모습', () => {
  it('사이트 화면에 뜬다고 적은 문구만 화면 이름을 단다', () => {
    for (const sign of HELP_SIGNS) {
      const look = helpLook(sign);
      if (look.kind !== 'state') continue;
      expect([sign.id, look.screen !== null]).toEqual([sign.id, !sign.where.includes('패널')]);
    }
  });

  it('누를 단추는 상태 사전의 첫 할 일과 같은 글이다', () => {
    expect(lookOf('eatbid-sign-in')).toMatchObject({
      action: CUSTOMER_STATES['eatbid.sign-in'].actions[0]?.label
    });
    expect(lookOf('eat-sign-in')).toMatchObject({ action: null });
  });

  it('이용권이 없거나 끝나면 값 자리에 문구가 서고 만료 앞이면 값이 그대로다', () => {
    expect(lookOf('value-pass-waiting')).toEqual({ kind: 'word', note: null });
    expect(lookOf('value-pass-ended').kind).toBe('word');
    expect(lookOf('value-pass-ending')).toEqual({ kind: 'value' });
  });
});
