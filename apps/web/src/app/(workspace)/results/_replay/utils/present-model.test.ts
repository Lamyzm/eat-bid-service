import { describe, expect, test } from 'bun:test';

import type { MyValueMethodWinsV1Response, ValueMethod } from '@eatbid/contracts/api/v1/me';

import { modelView } from './present-model';

const row = (method: ValueMethod, compared: number, replayWon: number) => ({
  method,
  figures: { compared, won: 4, replayWon }
});
const response = (rows: readonly ReturnType<typeof row>[]) =>
  ({ methods: rows }) as unknown as MyValueMethodWinsV1Response;

const PICKED = { method: 'selected', sole: null } as const;

describe('eatbid 값이었다면 낙찰 칸', () => {
  test('eatbid 추천과 합친 방식은 막대를 따로 세우지 않고 이름에 붙인다', () => {
    const view = modelView(response([row('selected', 97, 8), row('k2', 90, 8), row('b0', 97, 8)]), {
      method: 'selected',
      sole: 'k2'
    });
    if (view.kind !== 'counted') throw new Error('값이 있어야 한다');
    // B0는 건수가 같아도 고른 방식이 아니므로 남는다.
    expect(view.bars.map(({ name, sole }) => [name, sole])).toEqual([
      ['실제 낙찰', null],
      ['eatbid 추천', 'k2'],
      ['B0', null]
    ]);
  });

  test('고른 방식의 낙찰을 앞에 세우고, 실제 낙찰은 비교한 공고 안에서 센다', () => {
    const view = modelView(response([row('selected', 97, 8), row('k2', 97, 6)]), {
      method: 'k2',
      sole: null
    });
    expect(view).toMatchObject({ kind: 'counted', won: 6, compared: 97 });
    if (view.kind !== 'counted') throw new Error('값이 있어야 한다');
    expect(view.bars.map(({ name, count, share, tone }) => [name, count, share, tone])).toEqual([
      ['실제 낙찰', 4, 0.5, 'actual'],
      ['eatbid 추천', 8, 1, 'other'],
      ['K2', 6, 0.75, 'picked']
    ]);
  });

  test('비교한 공고가 없는 방식은 0건으로 그리지 않는다', () => {
    const view = modelView(response([row('selected', 10, 1), row('v6', 0, 0)]), PICKED);
    if (view.kind !== 'counted') throw new Error('값이 있어야 한다');
    expect(view.bars.map(({ key }) => key)).toEqual(['actual', 'selected']);
    expect(modelView(response([row('selected', 0, 0)]), PICKED)).toEqual({ kind: 'no-values' });
  });
});
