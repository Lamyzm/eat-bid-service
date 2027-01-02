import { CUSTOMER_STATES, HELP_GUIDE_ANCHORS } from '@eatbid/state-words';
import { describe, expect, test } from 'bun:test';

import { HELP_ARTICLE_SLUGS, movedGuideRoute, movedHelpRoute } from './help';

describe('도움말 주소', () => {
  test('확장과 화면이 여는 모든 도움말 이름에 글이 있다', () => {
    const named = [
      ...Object.values(CUSTOMER_STATES).flatMap(({ help }) => (help === undefined ? [] : [help])),
      // `start`는 글이 아니라 첫 화면의 자리다.
      ...Object.values(HELP_GUIDE_ANCHORS).filter((name) => name !== 'start')
    ];
    expect(named.filter((name) => !HELP_ARTICLE_SLUGS.some((slug) => slug === name))).toEqual([]);
    expect(new Set(HELP_ARTICLE_SLUGS).size).toBe(HELP_ARTICLE_SLUGS.length);
  });

  test('이미 보낸 도움말 링크는 같은 이름의 글로 간다', () => {
    expect(movedHelpRoute('#value-not-yet')).toBe('/help/value-not-yet');
    expect(movedHelpRoute('#install')).toBe('/help/install');
    expect(movedHelpRoute('#extend')).toBe('/help/extend');
  });

  test('옛 도움말의 묶음 이름은 문제 해결로 간다', () => {
    for (const group of ['#values', '#accounts', '#businesses', '#passes'])
      expect(movedHelpRoute(group)).toBe('/help/trouble');
  });

  test('첫 화면의 자리이거나 모르는 이름이면 첫 화면에 그대로 둔다', () => {
    for (const name of ['', '#start', '#zzz']) expect(movedHelpRoute(name)).toBeNull();
  });

  test('이미 보낸 사용 설명서 링크는 같은 내용의 글로 간다', () => {
    const moved = ['', '#1', '#2', '#3', '#4', '#5', '#6', '#7', '#stuck'].map(movedGuideRoute);
    expect(moved).toEqual([
      '/help',
      '/help/sign-in-and-register',
      '/help/sign-in-and-register',
      '/help/install',
      '/help/install',
      '/help/fill-amount',
      '/help/fill-amount',
      '/help/fill-amount',
      '/help/trouble'
    ]);
  });

  test('아직 옮기지 않은 사진 번호는 옛 설명서에 그대로 둔다', () => {
    for (const no of ['#8', '#9', '#10', '#11', '#12', '#13'])
      expect(movedGuideRoute(no)).toBeNull();
  });
});
