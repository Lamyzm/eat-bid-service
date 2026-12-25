import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ICON_SIZES, MANIFEST_ICONS } from './icon-sizes.mjs';

const read = (relative: string) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)));

/** PNG 머리(IHDR)의 가로·세로와 색 형식이다. 색 형식 6은 RGBA(투명 있음)다. */
function pngHeader(bytes: Buffer): { width: number; height: number; colorType: number } {
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colorType: bytes[25] ?? -1 };
}

describe('확장 아이콘', () => {
  test('manifest가 가리키는 PNG는 크기마다 있고 정사각형이며 투명 채널이 있다', () => {
    for (const { size } of ICON_SIZES) {
      const header = pngHeader(read(`../public/${MANIFEST_ICONS[String(size)]}`));
      expect({ size, ...header }).toEqual({ size, width: size, height: size, colorType: 6 });
    }
  });

  test('아이콘 원본의 색은 사이트 토큰 정본의 주 색과 그 위 글자 색뿐이다(초록 금지, #240)', () => {
    const svg = read('../art/icon.svg').toString('utf8');
    const css = read('../../web/src/styles/themes/eatbid.css').toString('utf8');
    const token = (name: string) => new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, 'iu').exec(css)?.[1]?.toLowerCase() ?? `(${name} 없음)`;
    const colors = new Set([...svg.matchAll(/#[0-9a-f]{6}/giu)].map((match) => match[0].toLowerCase()));
    expect([...colors].sort()).toEqual([token('--eb-brand'), token('--eb-on-brand')].sort());
  });
});
