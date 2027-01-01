import { describe, expect, test } from 'bun:test';

import { addPlaceOf } from './add-place';

const STORE = 'https://example.test/eatbid';

describe('확장을 추가하는 자리에 둘 것', () => {
  test('사이드 패널이 되는 크롬에서만 스토어 단추를 둔다', () => {
    expect(addPlaceOf('chromium', 'supported', STORE)).toEqual({ kind: 'add', storeUrl: STORE });
    expect(addPlaceOf('chromium', 'supported', null)).toEqual({ kind: 'gone' });
  });

  test('판정이 끝나기 전에는 기다린다', () => {
    expect(addPlaceOf('unknown', 'unknown', STORE).kind).toBe('waiting');
    expect(addPlaceOf('chromium', 'unknown', STORE).kind).toBe('waiting');
  });

  test('다른 브라우저와 휴대폰에는 갈 곳을 말한다', () => {
    expect(addPlaceOf('other-desktop', 'unknown', STORE).kind).toBe('open-chrome');
    expect(addPlaceOf('not-pc', 'unknown', STORE).kind).toBe('open-pc');
  });
});
