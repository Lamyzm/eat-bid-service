import { describe, expect, test } from 'bun:test';

import { presentRailModels } from './present-value-rail';

const money = (amount: string) => ({ amount, currency: 'KRW' as const });
const rate = (value: string) => ({ value, unit: 'percent' as const });

describe('공고 상세 값 모델 목록', () => {
  test('선정 모델 이름과 이유, 목록 머리, 모델마다 이름·설명·값·성적을 서버 순서 그대로 둔다', () => {
    const view = presentRailModels({
      registeredBusinessId: '3450',
      selection: {
        modelId: 'v6',
        reason: 'leader',
        windowFrom: '2026-06',
        windowTo: '2026-11',
        ruleVersion: 'sel-2026-12-16',
        scoreComputedAt: '2026-12-17T01:10:00Z'
      },
      windowAuctions: 178,
      models: [
        { modelId: 'k2', value: { amount: money('3549325.00'), baseRelativeRate: rate('89.6310') }, windowWins: 2 },
        { modelId: 'v6', value: { amount: money('3543604.00'), baseRelativeRate: rate('89.4870') }, windowWins: 6 },
        { modelId: 'b0', value: null, windowWins: null }
      ]
    } as never);

    expect(view.selectedName).toBe('V6');
    expect(view.reasonText).toBe('최근 6개월 성적 1등');
    expect(view.summaryText).toBe('모델 3개 · 최근 6개월(2026-06~11)');
    expect(view.lines.map((line) => [line.name, line.selected, line.valueText, line.winsText])).toEqual([
      ['K2', false, '89.631%', '이 값을 넣었다면 낙찰 2건'],
      ['V6', true, '89.487%', '이 값을 넣었다면 낙찰 6건'],
      ['B0', false, null, '이 기간엔 계산할 기록이 없어요']
    ]);
  });
});
