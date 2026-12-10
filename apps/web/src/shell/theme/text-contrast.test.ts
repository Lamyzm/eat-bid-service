import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const THEME = readFileSync(
  new URL('../../styles/themes/eatbid.css', import.meta.url),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//gu, '');

function tokens(selector: ':root' | '.dark'): Map<string, string> {
  const block =
    new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'u').exec(THEME)?.[1] ??
    '';
  return new Map(
    [...block.matchAll(/(--eb-[a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\s*;/giu)].map((match) => [
      match[1] ?? '',
      (match[2] ?? '').toLowerCase()
    ])
  );
}

function luminance(hex: string): number {
  const channels = [1, 3, 5]
    .map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort(
    (left, right) => right - left
  );
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe('글자 대비(#305)', () => {
  test('글자 세 단은 밝게·어둡게 모두 판·지면·눌림 회색 위에서 4.5:1 이상이다', () => {
    for (const selector of [':root', '.dark'] as const) {
      const theme = tokens(selector);
      for (const ink of ['--eb-ink-1', '--eb-ink-2', '--eb-ink-3']) {
        for (const ground of ['--eb-panel', '--eb-surface', '--eb-press']) {
          const ratio = contrast(theme.get(ink) ?? '#ffffff', theme.get(ground) ?? '#ffffff');
          expect({ selector, ink, ground, passes: ratio >= 4.5 }).toEqual({
            selector,
            ink,
            ground,
            passes: true
          });
        }
      }
    }
  });

  test('의미색 글자(주의·위험)는 밝게·어둡게 모두 판·지면·자기 옅은 바탕 위에서 4.5:1 이상이다', () => {
    for (const selector of [':root', '.dark'] as const) {
      const theme = tokens(selector);
      for (const [ink, weak] of [
        ['--eb-caution', '--eb-caution-weak'],
        ['--eb-danger', '--eb-danger-weak']
      ] as const) {
        for (const ground of ['--eb-panel', '--eb-surface', weak]) {
          const ratio = contrast(theme.get(ink) ?? '#ffffff', theme.get(ground) ?? '#ffffff');
          expect({ selector, ink, ground, passes: ratio >= 4.5 }).toEqual({
            selector,
            ink,
            ground,
            passes: true
          });
        }
      }
    }
  });
});
