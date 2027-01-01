import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import type { PanelFacts } from '../judge/panel-facts';
import { createSignInRenewal } from './sign-in-renewal';

const SIGNED_IN: PanelFacts['session'] = { kind: 'signed-in', account: 't***@example.com' };

function openedPanel() {
  let asked = 0;
  const settle = createSignInRenewal(() => { asked += 1; });
  return (time: string, session: PanelFacts['session'] = SIGNED_IN) => {
    settle({ session, now: Temporal.ZonedDateTime.from(`${time}:00+09:00[Asia/Seoul]`) });
    return asked;
  };
}

describe('로그인 연장을 부탁할 때', () => {
  test('로그인이 확인되면 한 번 부탁하고 같은 날에는 공고를 몇 번 옮겨도 다시 부탁하지 않는다', () => {
    const at = openedPanel();
    expect(at('2027-01-04T09:00')).toBe(1);
    expect(at('2027-01-04T09:01')).toBe(1);
    expect(at('2027-01-04T23:59')).toBe(1);
  });

  test('며칠째 열어 둔 패널에서는 날이 바뀐 뒤 처음 쓸 때 다시 부탁한다', () => {
    const at = openedPanel();
    at('2027-01-04T23:59');
    expect(at('2027-01-05T00:00')).toBe(2);
  });

  test('로그아웃했거나 로그인을 확인하지 못한 동안에는 부탁하지 않고, 로그인이 확인되면 부탁한다', () => {
    const at = openedPanel();
    expect(at('2027-01-04T09:00', { kind: 'signed-out' })).toBe(0);
    expect(at('2027-01-04T09:01', { kind: 'unavailable', referenceId: null })).toBe(0);
    expect(at('2027-01-04T09:02')).toBe(1);
  });
});
