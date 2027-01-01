import { describe, expect, test } from 'bun:test';

import type { InstallPhoto } from './install-steps';
import { photoCut } from './photo-cut';

const PHOTO: InstallPhoto = {
  src: '/sample.webp',
  width: 1000,
  height: 500,
  alt: '보기',
  mark: [805, 405, 90, 40]
};

describe('설치 사진 자르기', () => {
  test('자르지 않으면 사진 전체가 보이고 테는 누를 곳보다 사방 5px 크다', () => {
    const cut = photoCut(PHOTO);
    expect(cut.ratio).toBe(2);
    expect(cut.image).toEqual({ left: '0.000%', top: '0.000%', width: '100.000%' });
    expect(cut.mark).toEqual({
      left: '80.000%',
      top: '80.000%',
      width: '10.000%',
      height: '10.000%'
    });
    expect(cut.lens).toBeNull();
  });

  test('자르면 보이는 부분을 기준으로 자리를 다시 잡는다', () => {
    const cut = photoCut({ ...PHOTO, crop: [500, 250, 500, 250] });
    expect(cut.image).toEqual({ left: '-100.000%', top: '-100.000%', width: '200.000%' });
    expect(cut.mark).toEqual({
      left: '60.000%',
      top: '60.000%',
      width: '20.000%',
      height: '20.000%'
    });
  });

  test('키운 자리는 보이는 부분 밖으로 나가지 않는다', () => {
    const cut = photoCut({ ...PHOTO, lens: 2 });
    const [x = 0, y = 0] = (cut.lens?.origin ?? '')
      .split(' ')
      .map((part) => Number.parseFloat(part) / 100);
    const right = 800 + 100 + 100 * (1 - x);
    const bottom = 400 + 50 + 50 * (1 - y);
    expect(right).toBeLessThanOrEqual(1000);
    expect(bottom).toBeLessThanOrEqual(500);
  });
});
