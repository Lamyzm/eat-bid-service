import { describe, expect, test } from 'bun:test';

import { registerFirstInstall } from './first-install';

function fakeHost() {
  const opened: string[] = [];
  let installed: (details: { readonly reason: string }) => void = () => {};
  registerFirstInstall(
    {
      runtime: { onInstalled: { addListener: (listener) => (installed = listener) } },
      tabs: { create: async ({ url }) => opened.push(url) },
    },
    'https://site.test',
  );
  return { opened, signal: (reason: string) => installed({ reason }) };
}

describe('첫 설치 안내 탭', () => {
  test('처음 설치했을 때 도움말의 확장 열기 글을 탭 하나로 연다', () => {
    const fake = fakeHost();
    expect(fake.opened).toEqual([]);
    fake.signal('install');
    expect(fake.opened).toEqual(['https://site.test/help#open-panel']);
  });

  test('확장이나 크롬이 갱신됐을 때는 탭을 열지 않는다', () => {
    const fake = fakeHost();
    for (const reason of ['update', 'chrome_update', 'shared_module_update']) fake.signal(reason);
    expect(fake.opened).toEqual([]);
  });
});
