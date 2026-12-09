import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { BRAND_MARK_COLORS, META_THEME_COLORS } from './meta-theme-color';

const themeSource = readFileSync(
  new URL('../../styles/themes/eatbid.css', import.meta.url),
  'utf8'
);

function tokenIn(block: string, name: string): string | undefined {
  return block.match(new RegExp(`--eb-${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1]?.toLowerCase();
}

function surfaceIn(block: string): string | undefined {
  return tokenIn(block, 'surface');
}

describe('주소창 색(meta theme-color)', () => {
  test('밝게·어둡게 모두 토큰 파일의 지면 색과 같다', () => {
    const [light, dark] = themeSource.split(/^\.dark\s*\{/m);
    expect(surfaceIn(light ?? '')).toBe(META_THEME_COLORS.light);
    expect(surfaceIn(dark ?? '')).toBe(META_THEME_COLORS.dark);
  });
});

describe('로고·공유 그림 색', () => {
  const [light] = themeSource.split(/^\.dark\s*\{/m);

  test('밝게 테마의 주 색·주 색 위 글자·글자 1·판 색과 같다', () => {
    expect(tokenIn(light ?? '', 'brand')).toBe(BRAND_MARK_COLORS.brand);
    expect(tokenIn(light ?? '', 'on-brand')).toBe(BRAND_MARK_COLORS.onBrand);
    expect(tokenIn(light ?? '', 'ink-1')).toBe(BRAND_MARK_COLORS.ink);
    expect(tokenIn(light ?? '', 'panel')).toBe(BRAND_MARK_COLORS.panel);
  });

  test('파일로 둔 아이콘 SVG도 같은 주 색을 쓴다', () => {
    const icon = readFileSync(new URL('../../app/icon.svg', import.meta.url), 'utf8');
    expect(icon.toLowerCase()).toContain(`fill="${BRAND_MARK_COLORS.brand}"`);
  });
});
