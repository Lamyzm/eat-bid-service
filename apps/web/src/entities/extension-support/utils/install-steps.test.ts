import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from 'bun:test';

import {
  INSTALL_STEPS,
  installScene,
  PIN_FALLBACK,
  type InstallPhoto,
  type PhotoArea
} from './install-steps';

const PUBLIC_DIRECTORY = join(import.meta.dir, '../../../../public');
const SCENES = [
  { edge: false, narrow: false },
  { edge: false, narrow: true },
  { edge: true, narrow: false },
  { edge: true, narrow: true }
];

const photos: InstallPhoto[] = [
  ...INSTALL_STEPS.flatMap((step) =>
    SCENES.flatMap((scene) => installScene(step, scene).photo ?? [])
  ),
  PIN_FALLBACK.photo,
  { ...PIN_FALLBACK.photo, crop: PIN_FALLBACK.narrowCrop }
];

function inside([left, top, width, height]: PhotoArea, [x, y, w, h]: PhotoArea): boolean {
  return left >= x && top >= y && left + width <= x + w && top + height <= y + h;
}

describe('확장 설치 단계 자료', () => {
  test('마지막 단계만 빼고 어느 브라우저와 폭에서도 실제 화면 사진이 있다', () => {
    INSTALL_STEPS.forEach((step, index) => {
      for (const scene of SCENES)
        expect([step.title, installScene(step, scene).photo !== null]).toEqual([
          step.title,
          index < INSTALL_STEPS.length - 1
        ]);
    });
  });

  test('사진 파일이 있고 누를 곳은 보이는 부분 안에 있다', () => {
    for (const { src, width, height, mark, also, crop } of photos) {
      const shown: PhotoArea = crop ?? [0, 0, width, height];
      expect([src, existsSync(join(PUBLIC_DIRECTORY, src))]).toEqual([src, true]);
      expect([src, inside(shown, [0, 0, width, height])]).toEqual([src, true]);
      expect([src, inside(mark, shown)]).toEqual([src, true]);
      if (also !== undefined) expect([src, inside(also, shown)]).toEqual([src, true]);
    }
  });

  test('엣지에서는 엣지 화면 사진과 단추 이름을 쓴다', () => {
    const edge = INSTALL_STEPS.map((step) => installScene(step, { edge: true, narrow: false }));
    expect(edge[0]?.text).toContain('다른 스토어의 확장 허용');
    expect(edge[1]?.title).toBe('확장 추가를 눌러요');
    expect(edge.slice(2, 5).map((scene) => scene.photo?.src.includes('/edge-'))).toEqual([
      true,
      true,
      true
    ]);
  });

  test('확인 창 단계는 파란 단추가 취소라고 말한다', () => {
    expect(INSTALL_STEPS[1].text).toContain('파란 단추는 **취소**예요');
  });

  test('고정은 압정이 먼저고 압정이 없는 목록의 길도 말한다', () => {
    expect(INSTALL_STEPS[4].title).toContain('압정');
    expect(PIN_FALLBACK.text).toContain('점 세 개');
    expect(PIN_FALLBACK.text).toContain('툴바에 고정');
  });
});
