import { afterEach, describe, expect, test } from 'bun:test';

import { copyText } from './copy-text';

const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const stub = (value: unknown) =>
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });

afterEach(() => {
  if (original) Object.defineProperty(navigator, 'clipboard', original);
  else Reflect.deleteProperty(navigator, 'clipboard');
});

describe('글자를 클립보드에 넣기', () => {
  test('넣었으면 참을 준다', async () => {
    const written: string[] = [];
    stub({ writeText: async (value: string) => void written.push(value) });
    expect(await copyText('E261225-000001-0')).toBe(true);
    expect(written).toEqual(['E261225-000001-0']);
  });

  test('브라우저가 막거나 클립보드가 없으면 던지지 않고 거짓을 준다', async () => {
    stub({ writeText: async () => Promise.reject(new Error('denied')) });
    expect(await copyText('E261225-000001-0')).toBe(false);
    stub(undefined);
    expect(await copyText('E261225-000001-0')).toBe(false);
  });
});
