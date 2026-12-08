import { describe, expect, test } from 'bun:test';

import { EXTENSION_ID, EXTENSION_ORIGIN, EXTENSION_PUBLIC_KEY, extensionIdOf } from './extension-identity.mjs';

describe('확장 고정 id', () => {
  test('manifest 공개 키에서 크롬과 같은 셈으로 id가 나오고 운영 허용 목록 값과 같다', () => {
    expect(extensionIdOf(EXTENSION_PUBLIC_KEY)).toBe('cioiadncpcloimkghdbabhjpdmlcignh');
    expect(EXTENSION_ID).toBe('cioiadncpcloimkghdbabhjpdmlcignh');
    expect(EXTENSION_ORIGIN).toMatch(/^chrome-extension:\/\/[a-p]{32}$/u);
  });

  test('운영 Server의 Origin 허용 목록에 이 확장 origin이 있다', async () => {
    const patch = await Bun.file(new URL('../../../infra/envs/prod/patches/server-secret-env.patch.yaml', import.meta.url)).text();
    expect(patch).toContain(EXTENSION_ORIGIN);
  });
});
