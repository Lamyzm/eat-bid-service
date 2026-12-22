import { afterEach, describe, expect, mock, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

// 문은 요청 시점(`connection`)에 여는 조건을 보고, 닫혔으면 Next의 `notFound()`로 없는 화면(404)이 된다. 여기서는 그 두 길을 대역으로 바꿔
// 문이 무엇을 부르는지만 본다. bun의 `mock.module`은 되돌려지지 않으므로 다른 시험이 쓰지 않는 두 이름만 바꾼다.
const NOT_FOUND = new Error('NEXT_HTTP_ERROR_FALLBACK;404');
const realNavigation = await import('next/navigation');
const realServer = await import('next/server');
mock.module('next/navigation', () => ({
  ...realNavigation,
  notFound: () => {
    throw NOT_FOUND;
  }
}));
mock.module('next/server', () => ({ ...realServer, connection: async () => {} }));

const { PreviewGate } = await import('./preview-gate');
const { default: sitemap } = await import('@/app/sitemap');
const { INDEXABLE_SCREEN_PATHS } = await import('@/shell/site/public-paths');

const saved = { flag: process.env.EATBID_PARTS_PREVIEW, env: process.env.NODE_ENV };
afterEach(() => {
  if (saved.flag === undefined) delete process.env.EATBID_PARTS_PREVIEW;
  else process.env.EATBID_PARTS_PREVIEW = saved.flag;
  Object.assign(process.env, { NODE_ENV: saved.env });
});

function sourcesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const entry = path.join(directory, name);
    if (statSync(entry).isDirectory()) return sourcesUnder(entry);
    return /\.(?:ts|tsx)$/u.test(name) && !/\.test\.(?:ts|tsx)$/u.test(name) ? [entry] : [];
  });
}

const SRC = path.resolve(import.meta.dir, '../../../../..');

describe('부품 미리보기 문(preview-gate)', () => {
  test('운영(프로덕션 build)은 환경 값이 켜져 있어도 없는 화면(404)이다', async () => {
    process.env.EATBID_PARTS_PREVIEW = 'on';
    Object.assign(process.env, { NODE_ENV: 'production' });
    await expect(PreviewGate({ children: null })).rejects.toBe(NOT_FOUND);
  });

  test('환경 값이 없으면 개발 서버에서도 없는 화면이다', async () => {
    delete process.env.EATBID_PARTS_PREVIEW;
    Object.assign(process.env, { NODE_ENV: 'development' });
    await expect(PreviewGate({ children: null })).rejects.toBe(NOT_FOUND);
  });

  test('개발 서버에서 환경 값을 켜면 화면 안 주소 상태 경계와 함께 연다', async () => {
    process.env.EATBID_PARTS_PREVIEW = 'on';
    Object.assign(process.env, { NODE_ENV: 'development' });
    const opened = await PreviewGate({ children: null });
    expect(opened).toBeTruthy();
  });

  test('sitemap·색인 화면 목록·메뉴·머리 찾기 어디에도 미리보기로 가는 주소가 없다', () => {
    expect(sitemap().some((entry) => entry.url.includes('/preview'))).toBe(false);
    expect(INDEXABLE_SCREEN_PATHS.some((screen) => screen.startsWith('/preview'))).toBe(false);
    // 미리보기 화면 자신을 뺀 모든 web 소스에 미리보기 주소 글자값이 없다 — 메뉴(`shell/layout/nav-config.ts`)·명령 창·머리 찾기·routing 포함.
    // 주석이 화면 이름을 말하는 것은 링크가 아니라서 따옴표로 감싼 주소 글자값만 찾는다.
    const leaks = sourcesUnder(SRC).filter(
      (file) =>
        !file.includes(path.join('app', '(workspace)', 'preview')) &&
        /['"]\/preview/u.test(readFileSync(file, 'utf8'))
    );
    expect(leaks.map((file) => path.relative(SRC, file))).toEqual([]);
  });
});
