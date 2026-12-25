import { afterEach, describe, expect, test } from 'bun:test';

import {
  installExtension,
  noExtension,
  OLD,
  READY,
  restoreChrome
} from '../__fixtures__/fake-chrome';
import { askExtension, openNoticeInEat } from './site-extension';

afterEach(restoreChrome);

describe('사이트가 확장에 거는 말(#1438)', () => {
  test('확장이 하나도 없으면 묻지 못해도 던지지 않고 없다고 답한다', async () => {
    noExtension();
    expect(await askExtension()).toBe('none');
    expect(await openNoticeInEat('900000000001')).toBe(false);
  });

  test('다른 확장만 있어 우리 확장이 답하지 않으면 없다고 답한다', async () => {
    installExtension(() => undefined);
    expect(await askExtension()).toBe('none');
  });

  test('공고를 여는 일을 아는 확장과 모르는 옛 확장을 구분한다', async () => {
    installExtension(() => READY);
    expect(await askExtension()).toBe('ready');
    installExtension(() => OLD);
    expect(await askExtension()).toBe('old');
  });

  test('약속과 다른 답은 확장이 없는 것으로 읽는다', async () => {
    installExtension(() => ({ hello: 1 }));
    expect(await askExtension()).toBe('none');
    expect(await openNoticeInEat('900000000001')).toBe(false);
  });

  test('공고를 열어 달라고 할 때는 공고 id 하나만 싣고, 화면에 떴다는 답만 성공으로 본다', async () => {
    const { heard } = installExtension(() => ({ ok: true }));
    expect(await openNoticeInEat('900000000001')).toBe(true);
    expect(heard).toEqual([{ type: 'eatbid:open-notice', externalBidId: '900000000001' }]);
    installExtension(() => ({ ok: false, reason: 'not-shown' }));
    expect(await openNoticeInEat('900000000001')).toBe(false);
  });

  test('확장이 업데이트되는 순간처럼 말을 거는 일 자체가 실패해도 던지지 않는다', async () => {
    (globalThis as { chrome?: unknown }).chrome = {
      runtime: {
        sendMessage() {
          throw new Error('Extension context invalidated.');
        }
      }
    };
    expect(await askExtension()).toBe('none');
  });
});
