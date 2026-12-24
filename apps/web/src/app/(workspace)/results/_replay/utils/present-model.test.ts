import { describe, expect, test } from 'bun:test';

import type { MyValueMethodWinsV1Response, ValueMethod } from '@eatbid/contracts/api/v1/me';

import { modelView } from './present-model';

const row = (method: ValueMethod, compared: number, replayWon: number) => ({
  method,
  figures: { compared, won: 4, replayWon }
});
const response = (rows: readonly ReturnType<typeof row>[]) =>
  ({ methods: rows }) as unknown as MyValueMethodWinsV1Response;

describe('eatbid 값이었다면 낙찰 칸', () => {
  test('고른 방식의 낙찰을 앞에 세우고, 실제 낙찰은 비교한 공고 안에서 센다', () => {
    const view = modelView(response([row('selected', 97, 8), row('k2', 97, 6)]), 'k2');
    expect(view).toMatchObject({ kind: 'counted', won: 6, compared: 97 });
    if (view.kind !== 'counted') throw new Error('값이 있어야 한다');
    expect(view.bars.map(({ name, count, share, tone }) => [name, count, share, tone])).toEqual([
      ['실제 낙찰', 4, 0.5, 'actual'],
      ['eatbid 추천', 8, 1, 'other'],
      ['K2', 6, 0.75, 'picked']
    ]);
  });

  test('비교한 공고가 없는 방식은 0건으로 그리지 않는다', () => {
    const view = modelView(response([row('selected', 10, 1), row('v6', 0, 0)]), 'selected');
    if (view.kind !== 'counted') throw new Error('값이 있어야 한다');
    expect(view.bars.map(({ key }) => key)).toEqual(['actual', 'selected']);
    expect(modelView(response([row('selected', 0, 0)]), 'selected')).toEqual({ kind: 'no-values' });
  });
});
