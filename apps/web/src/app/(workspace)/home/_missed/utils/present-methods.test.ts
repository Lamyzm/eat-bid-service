import { describe, expect, test } from 'bun:test';

import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import { replayFigures } from '@/app/(workspace)/home/__fixtures__/home';
import { methodRows } from './present-methods';

type Method = MyValueMethodWinsV1Response['methods'][number];

const figures = replayFigures({ compared: 30, won: 4, replayWon: 9 });
const method = (name: Method['method'], counts: Parameters<typeof replayFigures>[0]): Method => ({
  method: name,
  figures: replayFigures(counts),
  months: []
});
const texts = (methods: Parameters<typeof methodRows>[1]) =>
  methodRows(figures, methods).map((row) => [row.name, row.figures?.won ?? null]);

describe('값 방식 표', () => {
  test('내가 넣은 값과 eatbid 추천은 방식 숫자를 읽기 전에도 서고, 방식 셋은 자리만 있다', () => {
    expect(texts(null)).toEqual([
      ['내가 넣은 값', '4건'],
      ['eatbid 추천', '9건'],
      ['eatbid K2', null],
      ['eatbid B0', null],
      ['eatbid V6', null]
    ]);
  });

  test('값이 있던 공고가 없는 방식은 비워 두고, 견줘 보니 하나도 없는 방식은 0건이다', () => {
    const methods = [method('k2', {}), method('b0', { compared: 12, replayWon: 0 })];
    expect(texts(methods).slice(2)).toEqual([
      ['eatbid K2', null],
      ['eatbid B0', '0건'],
      ['eatbid V6', null]
    ]);
  });

  test('강조하는 줄은 홈이 보이는 값을 낸 eatbid 추천 하나다', () => {
    expect(
      methodRows(figures, [])
        .filter(({ shown }) => shown)
        .map(({ name }) => name)
    ).toEqual(['eatbid 추천']);
  });
});
