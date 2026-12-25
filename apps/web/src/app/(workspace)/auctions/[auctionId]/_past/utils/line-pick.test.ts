import { describe, expect, test } from 'bun:test';

import { flipParty, namePick } from './line-pick';
import type { PastLine } from './past-lines';

const line = (key: string, on: boolean, added?: string) =>
  ({
    key,
    on,
    look: { swatch: `색 ${key}` },
    ...(added === undefined ? {} : { added: { party: added, name: `업체 ${added}`, tone: 0 } })
  }) as unknown as PastLine;

const LINES = [
  line('mine', true),
  line('own-20', false),
  line('model-k2', true),
  line('added-30', true, '30')
];

function recorded() {
  const calls: unknown[][] = [];
  return {
    calls,
    actions: {
      showLine: (...call: [string, boolean]) => void calls.push(['줄', ...call]),
      flipFirm: (...call: [string, string]) => void calls.push(['업체', ...call])
    }
  };
}

describe('명단에서 누른 업체의 줄', () => {
  test('처음부터 있는 내 사업장은 업체를 더하지 않고 그 줄을 켜고 끈다', () => {
    const { calls, actions } = recorded();
    flipParty(LINES, '10', actions, '10', '기준 사업장');
    flipParty(LINES, '10', actions, '20', '다른 사업장');
    expect(calls).toEqual([
      ['줄', 'mine', false],
      ['줄', 'own-20', true]
    ]);
  });

  test('줄이 없는 업체와 이미 더한 업체는 더하고 빼는 쪽으로 넘긴다', () => {
    const { calls, actions } = recorded();
    const pick = namePick(LINES, '10', actions);
    pick.flip({ party: '40', line: null, name: '새 업체' });
    pick.flip({ party: '30', line: null, name: '업체 30' });
    expect(calls).toEqual([
      ['업체', '40', '새 업체'],
      ['업체', '30', '업체 30']
    ]);
  });

  test('eatbid 값의 줄은 줄 이름으로 켜고 끈다', () => {
    const { calls, actions } = recorded();
    namePick(LINES, '10', actions).flip({ party: null, line: 'model-k2', name: 'eatbid K2' });
    expect(calls).toEqual([['줄', 'model-k2', false]]);
  });

  test('켜진 줄만 표지 색을 갖고 꺼졌거나 없는 줄은 갖지 않는다', () => {
    const { swatchOf } = namePick(LINES, '10', recorded().actions);
    expect(swatchOf({ party: '10', line: null })).toBe('색 mine');
    expect(swatchOf({ party: '30', line: null })).toBe('색 added-30');
    expect(swatchOf({ party: '20', line: null })).toBeNull();
    expect(swatchOf({ party: '40', line: null })).toBeNull();
  });
});
