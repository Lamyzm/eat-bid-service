/**
 * @module 책임: 사업장 값 칸 하나에 붙일 모델 표지 — 그 칸의 값을 실제로 낸 모델의 이름 — 를 값 모델 목록 칸에서 고른다(ADR 0124).
 *
 * 표지는 "이번 달 선정" 이름이 아니라 그 값을 낸 모델이다. 선정 모델 값이 이 공고에 없어 B0나 전국 규칙으로 물러선 칸에 선정 이름을 달면
 * 사장님이 그 값을 선정 모델 값으로 잘못 읽는다. 그래서 칸의 값이 선정 모델 줄의 이 공고 값과 같을 때만 단다. 전국 규칙 값은 모델이 아니라
 * 달지 않는다(`전국 값` 표지가 말한다).
 */
import type { BidBoardValueCellWire, BusinessValueModelsWire } from '@eatbid/contracts/api/v1/me';
import { valueModelWords } from '@eatbid/state-words';

export function producingModelName(
  cell: BidBoardValueCellWire,
  models: BusinessValueModelsWire | undefined
): string | null {
  if (models === undefined || cell.state !== 'value' || cell.method === 'national-rule') return null;
  const selected = models.models.find((line) => line.modelId === models.selection.modelId);
  if (selected?.value == null) return null;
  return selected.value.baseRelativeRate.value === cell.position.baseRelativeRate.value
    ? valueModelWords(selected.modelId).name
    : null;
}
