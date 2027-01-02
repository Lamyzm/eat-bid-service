import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//gu, '');
const THEME = read('../../../styles/themes/eatbid.css');
const BOARD = read('./expand-board.css');

const MODES = [':root', '.dark'] as const;
const TONES = ['blue', 'sky', 'teal', 'amber', 'grey'] as const;

function tokens(selector: (typeof MODES)[number]): ReadonlyMap<string, string> {
  const block =
    new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'u').exec(THEME)?.[1] ??
    '';
  return new Map(
    [...block.matchAll(/(--eb-[a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\s*;/giu)].map((match) => [
      match[1] ?? '',
      match[2] ?? ''
    ])
  );
}

function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5]
    .map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** 이름이 없는 색은 대비를 잴 수 없다. 조용히 넘어가지 않게 던진다. */
function contrast(theme: ReadonlyMap<string, string>, one: string, other: string): number {
  const [light = 0, dark = 0] = [one, other]
    .map((name) => {
      const hex = theme.get(name);
      if (hex === undefined) throw new Error(`색 토큰이 없다: ${name}`);
      return luminance(hex);
    })
    .toSorted((left, right) => right - left);
  return (light + 0.05) / (dark + 0.05);
}

const tooLow = (pairs: readonly (readonly [string, string])[], least: number) =>
  MODES.flatMap((mode) => {
    const theme = tokens(mode);
    return pairs
      .map(([ink, ground]) => ({ mode, ink, ground, ratio: contrast(theme, ink, ground) }))
      .filter(({ ratio }) => ratio < least);
  });

describe('펼침판 칸 색', () => {
  test('칸마다 글자와 보조 글자가 제 바탕 위에서 밝게·어둡게 모두 4.5:1 이상이다', () => {
    expect(
      tooLow(
        TONES.flatMap((tone) => [
          [`--eb-tile-${tone}-ink`, `--eb-tile-${tone}`] as const,
          [`--eb-tile-${tone}-sub`, `--eb-tile-${tone}`] as const
        ]),
        4.5
      )
    ).toEqual([]);
  });

  test('글자가 막대 위에 얹히는 색은 막대와 막대 바탕 위에서도 4.5:1 이상이다', () => {
    expect(
      tooLow(
        [
          ['--eb-tile-amber-ink', '--eb-tile-amber-mark'],
          ['--eb-tile-amber-ink', '--eb-tile-amber-track'],
          ['--eb-tile-sky-ink', '--eb-tile-sky-track'],
          ['--eb-tile-teal-ink', '--eb-tile-teal-track'],
          // 청록 칸 안에서 내 것을 가리키는 글자다.
          ['--eb-tile-sky-ink', '--eb-tile-teal'],
          ['--eb-tile-on-won', '--eb-tile-won'],
          // 파란 칸의 낙찰 글과, 사업자번호를 등록하는 진한 단추의 글이다.
          ['--eb-tile-blue-won', '--eb-tile-blue'],
          ['--eb-tile-blue-ink', '--eb-tile-blue-action'],
          ['--eb-tile-blue-ink', '--eb-tile-blue-bar-ground'],
          ['--eb-tile-blue-ink', '--eb-tile-blue-action-hover'],
          // 파란 칸의 추천 숫자와, 고른 사업장의 흰 칸에 서는 글이다.
          ['--eb-tile-blue-offer', '--eb-tile-blue'],
          ['--eb-tile-blue', '--eb-tile-blue-ink'],
          ['--eb-tile-blue-picked-sub', '--eb-tile-blue-ink'],
          ['--eb-tile-blue-picked-offer', '--eb-tile-blue-ink'],
          ['--eb-tile-blue-picked-won', '--eb-tile-blue-ink']
        ],
        4.5
      )
    ).toEqual([]);
  });

  test('닫는 ✕의 그림은 흰 판과 그 위 회색 바탕, hover 바탕에서 모두 3:1 이상이다', () => {
    expect(
      tooLow(
        ['--eb-panel', '--eb-tile-close', '--eb-tile-close-hover'].map(
          (ground) => ['--eb-ink-1', ground] as const
        ),
        3
      )
    ).toEqual([]);
  });

  test('판 스타일은 Chrome 109가 모르는 color-mix로 색을 섞지 않는다', () => {
    expect(BOARD).not.toContain('color-mix');
  });

  test('판 스타일은 칸 색 다섯의 여섯 이름을 빠짐없이 잇는다', () => {
    const PARTS = ['ground', 'ink', 'sub', 'mark', 'track', 'line'] as const;
    for (const tone of TONES) {
      const block = new RegExp(`\\[data-tile-tone='${tone}'\\] \\{([^}]*)\\}`, 'u').exec(
        BOARD
      )?.[1];
      for (const part of PARTS)
        expect(block).toContain(
          `--tile-${part}: var(--eb-tile-${tone}${part === 'ground' ? '' : `-${part}`});`
        );
    }
  });
});
