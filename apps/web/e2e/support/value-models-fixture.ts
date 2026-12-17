/**
 * @module 책임: e2e 가짜 서버의 값 모델 목록 칸(`include=value-models`, ADR 0124) — 사업장마다 이번 달 선정·이유와 K2·V6·B0 줄 — 을 값 칸에서
 * 정해진 규칙으로 만든다. 첫 사업장은 V6가 성적 1등인 업체, 둘째는 기록이 적어 전국 1등, 나머지는 1등(V6 16건)과 지난달 선정(K2 12건)이 4건 차이라 변경 기준(7건)에 못 미쳐 K2를 유지한 업체다.
 */
import type { BidBoardBusinessCellWire, BusinessValueModelsWire } from '@eatbid/contracts/api/v1/me';

type Position = NonNullable<BusinessValueModelsWire['models'][number]['value']>;

/** 기초금액 대비 %를 `delta`만큼 옮긴 같은 꼴의 값이다. 금액은 확인용이라 그대로 둔다. */
function shifted(position: Position, delta: number): Position {
  return { ...position, baseRelativeRate: { ...position.baseRelativeRate, value: (Number(position.baseRelativeRate.value) + delta).toFixed(4) } };
}

export function valueModelsFor(cells: readonly BidBoardBusinessCellWire[]): BusinessValueModelsWire[] {
  return cells.map((entry, index) => {
    const position = entry.cell.state === 'value' ? (entry.cell.position as Position) : null;
    const kind = index === 0 ? 'v6' : index === 1 ? 'few' : 'kept';
    const wins = kind === 'v6' ? { k2: 2, v6: 6, b0: 4 } : kind === 'few' ? { k2: null, v6: 3, b0: 2 } : { k2: 12, v6: 16, b0: 12 };
    const selected = kind === 'v6' ? 'v6' : 'k2';
    const valueOf = (modelId: 'k2' | 'v6' | 'b0') => {
      if (position === null) return null;
      // 고객 값 칸은 선정 모델 값이다. 다른 모델 값은 그 값에서 조금 옮겨 서로 다르게 보인다.
      const offset = { k2: 0, v6: 0.144, b0: -0.21 }[modelId] - { k2: 0, v6: 0.144, b0: -0.21 }[selected];
      return offset === 0 ? position : shifted(position, offset);
    };
    return {
      registeredBusinessId: entry.registeredBusinessId,
      selection: {
        modelId: selected,
        reason: kind === 'v6' ? 'leader' : kind === 'few' ? 'few-records' : 'kept',
        windowFrom: '2026-06',
        windowTo: '2026-11',
        ruleVersion: 'sel-2026-12-16',
        scoreComputedAt: '2026-12-17T01:10:00Z'
      },
      windowAuctions: kind === 'few' ? 40 : 178,
      models: (['k2', 'v6', 'b0'] as const).map((modelId) => ({ modelId, value: valueOf(modelId), windowWins: wins[modelId] }))
    };
  });
}
