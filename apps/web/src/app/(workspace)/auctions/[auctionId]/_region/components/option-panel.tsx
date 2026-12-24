/** @module 책임: 좁은 화면에서 선택지가 적은 조건 하나를 고르는 판이다. */
'use client';

import { choicesOf, type ChoiceKey } from '../utils/choices';
import { CONDITION_NAMES, type RegionCondition } from '../utils/condition';
import { OptionRows } from './option-rows';

export function OptionPanel({
  panel,
  condition,
  first,
  onChange
}: {
  readonly panel: ChoiceKey;
  readonly condition: RegionCondition;
  readonly first: RegionCondition;
  readonly onChange: (next: Partial<RegionCondition>) => void;
}) {
  const { options, value, pick } = choicesOf(panel, condition, first);
  return (
    <OptionRows
      label={CONDITION_NAMES[panel]}
      value={value}
      rows={options}
      onPick={(next) => onChange(pick(next))}
    />
  );
}
