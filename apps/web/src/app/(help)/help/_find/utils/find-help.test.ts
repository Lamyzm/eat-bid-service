import { Temporal } from '@eatbid/domain';
import {
  CUSTOMER_STATES,
  FLOOR_88_NO_VALUE,
  NO_VALUE_WORD,
  customerStateCopy
} from '@eatbid/state-words';
import { describe, expect, test } from 'bun:test';

import { buildHelpArticleRoute } from '@/routing/help';

import { HELP_ARTICLES } from '@/app/(help)/help/_utils/help-shelves';
import { findHelp } from './find-help';

const first = (typed: string) => findHelp(typed)[0]?.href;
const STATES = Object.values(CUSTOMER_STATES);

describe('도움말 찾기', () => {
  test('화면에 뜬 글을 그대로 적으면 그 답이 맨 앞에 나온다', () => {
    const signs = STATES.flatMap(({ title, help }) =>
      help === undefined || typeof title !== 'string' ? [] : [[title, help] as const]
    );
    expect(signs.length).toBeGreaterThan(10);
    expect(signs.map(([title]) => first(title))).toEqual(
      signs.map(([, help]) => buildHelpArticleRoute(help))
    );
  });

  test('날짜와 곳 수가 든 글은 숫자가 달라도 찾는다', () => {
    const today = Temporal.PlainDate.from('2027-03-02');
    const ending = customerStateCopy('value.pass-ending', {
      today,
      expiresOn: today.add({ days: 5 })
    });
    const some = customerStateCopy('business.checking-some', { businesses: ['가', '나', '다'] });
    expect(first(ending.title)).toBe('/help/value-pass-ending');
    expect(first(some.title)).toBe('/help/business-checking-some');
  });

  test('확장의 큰 숫자 자리에 뜨는 짧은 말로도 찾는다', () => {
    expect(first(NO_VALUE_WORD)).toBe('/help/value-not-offered');
    expect(first(FLOOR_88_NO_VALUE)).toBe('/help/value-not-offered');
    expect(first(String(CUSTOMER_STATES['value.not-yet'].label))).toBe('/help/value-not-yet');
  });

  test('글 제목을 그대로 적으면 그 글이 맨 앞에 나온다', () => {
    expect(HELP_ARTICLES.map(({ title }) => first(title))).toEqual(
      HELP_ARTICLES.map(({ slug }) => buildHelpArticleRoute(slug))
    );
  });

  test('띄어쓰기를 빼거나 기억나는 만큼만 적어도 찾는다', () => {
    expect(first('아직계산전')).toBe('/help/value-not-yet');
    expect(first('값이 안 나와요')).toBe('/help/value-not-yet');
    expect(first('압정')).toBe('/help/open-panel');
    expect(findHelp('압정').map(({ href }) => href)).toContain('/help/install');
    expect(first('금액 칸에 넣기')).toBe('/help/fill-amount');
  });

  test('글 끝에만 적힌 말로도 찾는다', () => {
    expect(first('엣지')).toBe('/help/install');
    expect(findHelp('열기 단추가 없어요').map(({ href }) => href)).toContain('/help/open-panel');
  });

  test('낱말의 차례가 글과 달라도 모두 든 글을 찾는다', () => {
    expect(first('업체 추가')).toBe('/help/sign-in-and-register');
    expect(first('크롬 압정')).toBe('/help/install');
    expect(findHelp('크롬 zzzz')).toEqual([]);
  });

  test('아직 옮기지 않은 화면 글은 옛 설명서의 그 자리로 간다', () => {
    expect(first('홈')).toBe('/guide#8');
  });

  test('맞는 글이 없거나 빈 칸이면 아무것도 내지 않는다', () => {
    expect(findHelp('zzzz')).toEqual([]);
    expect(findHelp('  ')).toEqual([]);
  });
});
