import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (relative: string) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');
const PANEL_CSS = read('./panel.css');
const WEB_THEME = read('../../../web/src/styles/themes/eatbid.css');

/** 선택자 블록 하나의 `--eb-*` 값을 모은다. 주석은 걷는다. */
function ebTokens(css: string, selector: ':root' | '.dark'): Map<string, string> {
  const plain = css.replace(/\/\*[\s\S]*?\*\//gu, '');
  const block = new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'u').exec(plain)?.[1] ?? '';
  return new Map([...block.matchAll(/(--eb-[a-z0-9-]+)\s*:\s*([^;]+);/gu)].map((match) => [match[1] ?? '', (match[2] ?? '').trim().toLowerCase()]));
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((left, right) => right - left);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe('확장 패널 색 토큰', () => {
  test('패널의 --eb-* 값은 사이트 토큰 정본(eatbid.css 밝게)과 같다', () => {
    const panel = ebTokens(PANEL_CSS, ':root');
    const web = ebTokens(WEB_THEME, ':root');
    expect(panel.size).toBeGreaterThan(0);
    for (const [name, value] of panel) expect({ name, value }).toEqual({ name, value: web.get(name) ?? '(정본에 없음)' });
  });

  test('주 단추 파랑 위 흰 글자는 밝게·어둡게 모두 4.5:1 이상이다(#304)', () => {
    for (const selector of [':root', '.dark'] as const) {
      const tokens = ebTokens(WEB_THEME, selector);
      const ratio = contrast(tokens.get('--eb-on-brand') ?? '', tokens.get('--eb-brand') ?? '');
      expect({ selector, passes: ratio >= 4.5 }).toEqual({ selector, passes: true });
    }
  });
});
