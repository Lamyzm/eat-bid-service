import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ART_SOURCES } from '@eatbid/state-words';

import { FIGURE_ART_FILES, PAGE_ART_FILES } from './state-art';

const PUBLIC = join(import.meta.dir, '../../../public');

describe('상태 그림 파일', () => {
  test('그림 파일이 있는 열쇠는 모두 사전에 원천(고른 이모지)이 있다', () => {
    for (const art of Object.keys(PAGE_ART_FILES)) {
      expect(ART_SOURCES[art as keyof typeof ART_SOURCES]).toBeDefined();
    }
  });

  test('정지 그림과 움직이는 그림 파일이 public에 실제로 있고 Fluent 라이선스 전문이 함께 실린다', () => {
    for (const files of Object.values(PAGE_ART_FILES)) {
      expect(existsSync(join(PUBLIC, files!.still))).toBe(true);
      expect(existsSync(join(PUBLIC, files!.animated))).toBe(true);
    }
    expect(existsSync(join(PUBLIC, 'states/LICENSE-fluentui-emoji.txt'))).toBe(true);
  });

  test('숫자 카드 3D 그림 여덟 장은 webp와 원본 png가 public에 실제로 있다', () => {
    expect(Object.keys(FIGURE_ART_FILES)).toHaveLength(8);
    for (const files of Object.values(FIGURE_ART_FILES)) {
      expect(existsSync(join(PUBLIC, files.webp))).toBe(true);
      expect(existsSync(join(PUBLIC, files.png))).toBe(true);
    }
  });
});
