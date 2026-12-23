import { describe, expect, test } from 'bun:test';

import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';

import manifest from './manifest';

describe('웹 앱 manifest', () => {
  test('설치한 앱은 랜딩이 아니라 대시보드 첫 주소로 열린다', () => {
    expect(manifest().start_url).toBe(DASHBOARD_HOME_PATH);
  });

  test('첫 주소를 바꿔도 이미 설치한 앱이 같은 앱으로 남도록 id는 처음 값인 `/`로 둔다', () => {
    expect(manifest().id).toBe('/');
  });
});
