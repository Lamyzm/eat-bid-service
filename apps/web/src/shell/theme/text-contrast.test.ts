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
  const [light, dark] = [luminance(foreground), luminance(background)].toSorted(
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

  test('의미색 글자(주의·위험)는 밝게·어둡게 모두 판·지면·눌림 회색·자기 옅은 바탕 위에서 4.5:1 이상이다', () => {
    for (const selector of [':root', '.dark'] as const) {
      const theme = tokens(selector);
      for (const [ink, weak] of [
        ['--eb-caution', '--eb-caution-weak'],
        ['--eb-danger', '--eb-danger-weak']
      ] as const) {
        // 하한미달 글은 hover 줄(눌림 회색) 위에도 온다(계획 08 §8.3).
        for (const ground of ['--eb-panel', '--eb-surface', '--eb-press', weak]) {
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

  test('부품판 값(#912)은 밝게·어둡게 두 벌이 모두 있다', () => {
    const light = [...tokens(':root').keys()].toSorted();
    const dark = [...tokens('.dark').keys()].toSorted();
    expect(dark).toEqual(light);
    for (const name of [
      '--eb-danger-mark',
      '--eb-ink-4',
      '--eb-ink-5',
      '--eb-line-2',
      '--eb-brand-weak-2',
      '--eb-map-1',
      '--eb-map-2',
      '--eb-map-3',
      '--eb-map-4',
      '--eb-map-5'
    ]) {
      expect(light).toContain(name);
    }
    expect(tokens(':root').get('--eb-danger')).toBe('#c8202d');
    expect(tokens(':root').get('--eb-caution')).toBe('#8a5300');
  });

  test('빨강 표지(그림 선·모양)는 밝게·어둡게 모두 판·지면·눌림 회색 위에서 3:1 이상이다', () => {
    // 글자가 아닌 그림 요소의 기준은 3:1이다(WCAG 1.4.11). 글자는 --eb-danger가 맡는다.
    for (const selector of [':root', '.dark'] as const) {
      const theme = tokens(selector);
      for (const ground of ['--eb-panel', '--eb-surface', '--eb-press']) {
        const ratio = contrast(
          theme.get('--eb-danger-mark') ?? '#ffffff',
          theme.get(ground) ?? '#ffffff'
        );
        expect({ selector, ground, passes: ratio >= 3 }).toEqual({
          selector,
          ground,
          passes: true
        });
      }
    }
  });

  test('개찰 다시 보기의 글자는 밝게·어둡게가 같은 무대의 바탕·칸 위에서 4.5:1 이상이다', () => {
    // 무대 색은 두 테마가 같아 :root와 .dark를 함께 받는 블록 하나에 있다(PDR-0040).
    const stage = new Map(
      [...THEME.matchAll(/:root,\s*\.dark\s*\{([^}]*)\}/gu)].flatMap(([, block = '']) =>
        [...block.matchAll(/--eb-replay-([a-z-]+)\s*:\s*(#[0-9a-f]{6})\s*;/giu)].map(
          ([, name = '', hex = '']) => [name, hex] as const
        )
      )
    );
    const texts = ['ink', 'soft', 'below-ink', 'won-ink', 'mine-ink', 'recommended-ink'];
    const pairs = [
      ...texts.flatMap((ink) => ['ground', 'panel'].map((ground) => ({ ink, ground }))),
      { ink: 'ball-ink', ground: 'ball' }
    ];
    for (const { ink, ground } of pairs) {
      const ratio = contrast(stage.get(ink) ?? '#000000', stage.get(ground) ?? '#ffffff');
      expect({ ink, ground, passes: ratio >= 4.5 }).toEqual({ ink, ground, passes: true });
    }
  });

  test('그림 전용 색(글자 4·5, 선 2, 지도, 빨강 표지)은 글자 이름(text-*)을 만들지 않는다', () => {
    // Tailwind는 @theme의 `--color-*` 하나에서 text·fill·bg를 함께 만든다. 그림 전용 색이 그 이름을 가지면
    // `text-ink-4`처럼 4.5:1에 못 미치는 글자가 생긴다.
    for (const name of ['ink-4', 'ink-5', 'line-2', 'danger-mark', 'map-1', 'map-5']) {
      expect(THEME.includes(`--color-${name}:`)).toBe(false);
      expect(THEME.includes(`@utility text-${name}`)).toBe(false);
    }
  });
});
