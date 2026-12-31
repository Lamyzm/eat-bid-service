import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from 'bun:test';

import { INSTALL_STEPS } from './install-steps';

const PUBLIC_DIRECTORY = join(import.meta.dir, '../../../../public');

describe('확장 설치 단계 자료', () => {
  test('단계는 여섯이고 단계마다 누를 곳을 두른 사진이 있다', () => {
    expect(INSTALL_STEPS).toHaveLength(6);
    for (const step of INSTALL_STEPS)
      expect([step.title, step.photos.some((photo) => photo.mark !== null)]).toEqual([
        step.title,
        true
      ]);
  });

  test('사진 파일이 있고 누를 곳은 사진 안에 있다', () => {
    for (const { src, width, height, mark } of INSTALL_STEPS.flatMap((step) => step.photos)) {
      expect([src, existsSync(join(PUBLIC_DIRECTORY, src))]).toEqual([src, true]);
      if (mark === null) continue;
      const [left, top, markWidth, markHeight] = mark;
      expect(left + markWidth).toBeLessThanOrEqual(width);
      expect(top + markHeight).toBeLessThanOrEqual(height);
    }
  });

  test('확인 창 단계는 파란 단추가 취소라고 말한다', () => {
    expect(INSTALL_STEPS[1]?.texts.join(' ')).toContain('파란 단추는 **취소**예요');
  });

  test('단추가 이미 보이면 건너뛰라 하고 고정은 압정이 먼저다', () => {
    expect(INSTALL_STEPS[2]?.title).toContain('파란 e 단추를 찾아요');
    expect(INSTALL_STEPS[2]?.texts.join(' ')).toContain('바로 6번으로');
    expect(INSTALL_STEPS[4]?.title).toContain('압정');
    expect(INSTALL_STEPS[4]?.texts.join(' ')).toContain('압정이 없으면');
    expect(INSTALL_STEPS[4]?.photos.map((photo) => photo.caption)).toEqual([
      '압정이 없을 때',
      '압정이 없을 때'
    ]);
  });
});
