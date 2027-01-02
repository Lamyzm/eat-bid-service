import { describe, expect, test } from 'bun:test';

import { placePlot, placeRounds, type PastNotice } from './place-plot';

const at = (text: string) => ({ text, at: Number(text) });
const round = (key: string, month: number, monthDay = `${month}월 24일`): PastNotice => ({
  key,
  month,
  monthDay,
  floor: at('89.727'),
  win: at('89.876')
});
const mark = (key: string, text: string) => ({ key, rate: at(text), isOffer: true });
const SIZE = { width: 460, height: 380 };

describe('이번 값과 지난 낙찰을 견주는 그림', () => {
  test('한 달에 두 번 낸 학교는 날짜로 부른다', () => {
    expect(placeRounds([round('1', 10), round('2', 11)]).map(({ name }) => name)).toEqual([
      '10월',
      '11월'
    ]);
    const twice = [round('1', 11, '11월 3일'), round('2', 11)];
    expect(placeRounds(twice).map(({ name }) => name)).toEqual(['11.3', '11.24']);
  });

  test('자릿수를 빠뜨린 값은 왼쪽 끝에 서고 나머지의 간격은 그대로다', () => {
    const rounds = placeRounds([round('1', 10), round('2', 11)]);
    const plot = (marks: readonly ReturnType<typeof mark>[]) =>
      placePlot({ ...SIZE, rounds, marks, standingKey: 'a' });
    const alone = plot([mark('a', '89.804')]);
    const withFar = plot([mark('a', '89.804'), mark('b', '8.981')]);
    expect(withFar?.standing?.x).toBe(alone?.standing?.x ?? Number.NaN);
    expect(withFar?.others).toEqual([{ key: 'b', x: 40 }]);
  });

  test('낮은 칸에서는 오래된 공고부터 빼고 이번 줄은 늘 남긴다', () => {
    const rounds = placeRounds([6, 7, 8, 9, 10, 11].map((month) => round(String(month), month)));
    const low = placePlot({ width: 300, height: 110, rounds, marks: [], standingKey: null });
    expect(low?.rows.map(({ name }) => name)).toEqual(['10월', '11월']);
    expect(low?.nowY).toBeGreaterThan(low?.rows.at(-1)?.y ?? 0);
  });

  test('지난 공고도 이번 값도 없으면 그리지 않는다', () => {
    expect(placePlot({ ...SIZE, rounds: [], marks: [], standingKey: null })).toBeNull();
  });
});
