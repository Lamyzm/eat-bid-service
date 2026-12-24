import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { drawableShapeKeys, SIDO_SHAPE_KEYS, unusedShapeKeys } from './sido-shape-keys';

const sheet = readFileSync(new URL('../components/sido-shapes.svg', import.meta.url), 'utf8');

describe('시도 지도 도형 id', () => {
  test('도형 파일의 id와 코드가 아는 id가 같다', () => {
    const drawn = [...sheet.matchAll(/<path id="([^"]+)"/gu)].map(([, id]) => id);
    expect(drawn.toSorted()).toEqual([...SIDO_SHAPE_KEYS].toSorted());
  });

  test('도형이 없는 id는 그리지 않는다', () => {
    expect(drawableShapeKeys(['gwangju', 'south-jeolla', 'pyongyang'])).toEqual([
      'gwangju',
      'south-jeolla'
    ]);
  });

  test('어느 시도도 쓰지 않은 도형만 바탕으로 남긴다', () => {
    const [missing, ...used] = SIDO_SHAPE_KEYS;
    expect(unusedShapeKeys(used)).toEqual([missing]);
  });
});
