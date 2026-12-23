import { describe, expect, test } from 'bun:test';

import { producingModelName } from './present-value-model';

const position = (value: string) => ({
  amount: { amount: '3543604.00', currency: 'KRW' as const },
  baseRelativeRate: { value, unit: 'percentage-points' as const }
});
const models = {
  registeredBusinessId: '8004',
  selection: {
    modelId: 'v6',
    reason: 'leader' as const,
    windowFrom: '2026-06',
    windowTo: '2026-11',
    ruleVersion: 'sel-2026-12-16',
    scoreComputedAt: null
  },
  windowAuctions: 178,
  models: [
    { modelId: 'k2', value: position('89.6310'), windowWins: 2 },
    { modelId: 'v6', value: position('89.4870'), windowWins: 6 }
  ]
};

describe('값 칸의 모델 표지', () => {
  test('칸 값이 선정 모델의 이 공고 값과 같을 때만 그 모델 이름을 단다', () => {
    const cell = { state: 'value' as const, method: 'market-pick' as const, position: position('89.4870'), nationalReason: null };
    expect(producingModelName(cell, models)).toBe('V6');
  });

  test('선정 모델 값이 없어 다른 값으로 물러선 칸과 전국 규칙 칸에는 달지 않는다', () => {
    const fallback = { state: 'value' as const, method: 'market-pick' as const, position: position('89.2170'), nationalReason: null };
    const national = { state: 'value' as const, method: 'national-rule' as const, position: position('89.4870'), nationalReason: null };
    expect(producingModelName(fallback, models)).toBeNull();
    expect(producingModelName(national, models)).toBeNull();
    expect(producingModelName({ state: 'not-computed' }, models)).toBeNull();
  });
});
