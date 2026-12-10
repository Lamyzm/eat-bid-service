import { describe, expect, test } from 'bun:test';

import { registerSelfUpdate, SELF_UPDATE, type SelfUpdateHost } from './self-update';

const EXTENSION = 'chrome-extension://abc/';

function fakeHost(status: string) {
  type Listener = Parameters<SelfUpdateHost['runtime']['onMessage']['addListener']>[0];
  let message: Listener = () => undefined;
  let available: () => void = () => undefined;
  const events: string[] = [];
  const host: SelfUpdateHost = {
    runtime: {
      getURL: () => EXTENSION,
      requestUpdateCheck: async () => (events.push('check'), { status }),
      reload: () => void events.push('reload'),
      onUpdateAvailable: { addListener: (added) => (available = added) },
      onMessage: { addListener: (added) => (message = added) },
    },
  };
  registerSelfUpdate(host);
  const press = (url: string) => new Promise<string | null>((resolve) => {
    const kept = message({ type: SELF_UPDATE }, { url }, (response) => resolve(response.status));
    if (kept !== true) resolve(null);
  });
  return { press, events, arrive: () => available() };
}

describe('확장 자기 갱신', () => {
  test('누르기 전에는 새 버전이 와도 다시 띄우지 않는다', () => {
    const fake = fakeHost('no_update');
    fake.arrive();
    expect(fake.events).toEqual([]);
  });

  test('누르면 스토어에 묻고, 새 버전을 다 받으면 그때 다시 띄운다', async () => {
    const fake = fakeHost('update_available');
    expect(await fake.press(`${EXTENSION}sidepanel.html`)).toBe('update_available');
    expect(fake.events).toEqual(['check']);
    fake.arrive();
    expect(fake.events).toEqual(['check', 'reload']);
  });

  test('이미 받아 둔 새 버전이 있으면 묻지 않고 바로 적용한다', async () => {
    const fake = fakeHost('update_available');
    fake.arrive();
    expect(await fake.press(`${EXTENSION}sidepanel.html`)).toBeNull();
    expect(fake.events).toEqual(['reload']);
  });

  test('eaT 화면 쪽이 보낸 부탁은 받지 않는다', async () => {
    const fake = fakeHost('update_available');
    expect(await fake.press('https://ns.eat.co.kr/ep/detail')).toBeNull();
    expect(fake.events).toEqual([]);
  });
});
