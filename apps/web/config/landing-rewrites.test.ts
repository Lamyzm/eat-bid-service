import { describe, expect, test } from 'bun:test';
import { matchHas } from 'next/dist/shared/lib/router/utils/prepare-destination';

import { createLandingRewrites } from './landing-rewrites';

type MatchRequest = Parameters<typeof matchHas>[0];

/** Next 서버가 rewrite 조건을 볼 때 쓰는 함수를 그대로 부른다. 맞으면 목적지 query에 붙일 값, 아니면 `false`다. */
function matched(cookies: Record<string, string>) {
  return createLandingRewrites().map((rewrite) =>
    matchHas({ cookies, headers: {} } as unknown as MatchRequest, {}, rewrite.has)
  );
}

describe('로그인한 사람의 랜딩 재작성', () => {
  test('개발과 Secure 배포의 세션 쿠키 이름 둘 다 루트를 로그인한 사람의 랜딩으로 넘긴다', () => {
    expect(
      createLandingRewrites().map(({ source, has, destination }) => [
        source,
        has.map(({ key }) => key),
        destination
      ])
    ).toEqual([
      ['/', ['better-auth.session_token'], '/landing-signed-in'],
      ['/', ['__Secure-better-auth.session_token'], '/landing-signed-in']
    ]);
  });

  test('세션 토큰 값은 목적지 query로 옮기지 않는다', () => {
    expect(matched({ 'better-auth.session_token': 'secret' })).toEqual([{}, false]);
    expect(matched({ '__Secure-better-auth.session_token': 'secret' })).toEqual([false, {}]);
  });

  test('세션 토큰이 없거나 다른 쿠키만 있으면 처음 온 사람의 랜딩을 보인다', () => {
    expect(matched({})).toEqual([false, false]);
    expect(matched({ 'better-auth.session_data': 'copy', active_theme: 'dark' })).toEqual([
      false,
      false
    ]);
  });
});
