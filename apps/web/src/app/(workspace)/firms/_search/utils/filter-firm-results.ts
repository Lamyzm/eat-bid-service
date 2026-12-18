/**
 * @module 책임: 업체 찾기 한 쪽 줄에 거는 조건(지역 시도·마지막 투찰 때·낙찰 있음)의 거름, 칸 옆 숫자, 칩 글을 낸다. 묶음 안은 여럿 OR, 묶음
 * 사이는 AND이고 처음엔 모든 칸이 켜져 `조건 없음`이다(시안 core9 firm-search). 화면 안에서만 거르고 서버를 다시 부르지 않는다 — 다시 부르면
 * 하루 검색 횟수를 쓴다.
 */
import {
  LAST_BID_GROUPS,
  WON_GROUPS,
  type FirmResultRowView,
  type FirmResultsView
} from './present-firm-results';

export type ConditionKey = 'area' | 'last' | 'won';

/** 묶음마다 꺼 둔 칸이다. 비어 있으면 그 묶음은 거르지 않는다. 켠 칸 대신 끈 칸을 쥐어, 다음 쪽에서 새 시도가 나와도 처음부터 켜져 있다. */
export type FirmConditions = Readonly<Record<ConditionKey, ReadonlySet<string>>>;

export const NO_CONDITIONS: FirmConditions = {
  area: new Set(),
  last: new Set(),
  won: new Set()
};

export const CONDITION_LEGEND: Readonly<Record<ConditionKey, string>> = {
  area: '지역',
  last: '마지막 투찰',
  won: '낙찰'
};

export function conditionValues(
  results: FirmResultsView
): Readonly<Record<ConditionKey, readonly string[]>> {
  return { area: results.areaGroups, last: LAST_BID_GROUPS, won: WON_GROUPS };
}

function valueOf(row: FirmResultRowView, key: ConditionKey): string | null {
  switch (key) {
    case 'area':
      return row.areaGroup;
    case 'last':
      return row.lastGroup;
    case 'won':
      return row.wonGroup;
  }
}

const KEYS: readonly ConditionKey[] = ['area', 'last', 'won'];

function passes(row: FirmResultRowView, conditions: FirmConditions): boolean {
  return KEYS.every((key) => {
    const off = conditions[key];
    if (off.size === 0) return true;
    const value = valueOf(row, key);
    // 마지막 투찰을 모르는 줄은 그 묶음을 하나라도 끄면 빠진다 — 어느 칸에 걸리는지 모르는 줄을 남은 칸에 넣지 않는다.
    return value !== null && !off.has(value);
  });
}

export function narrowed(conditions: FirmConditions): boolean {
  return KEYS.some((key) => conditions[key].size > 0);
}

export function filterRows(
  rows: readonly FirmResultRowView[],
  conditions: FirmConditions
): readonly FirmResultRowView[] {
  return rows.filter((row) => passes(row, conditions));
}

/** 칸 옆 숫자다. 다른 묶음 조건은 그대로 두고 그 칸에 걸리는 업체 수다. */
export function facetCount(
  rows: readonly FirmResultRowView[],
  conditions: FirmConditions,
  key: ConditionKey,
  value: string
): number {
  const others = { ...conditions, [key]: new Set<string>() };
  return filterRows(rows, others).filter((row) => valueOf(row, key) === value).length;
}

/** 칸 하나를 켜거나 끈 조건이다. */
export function toggle(
  conditions: FirmConditions,
  key: ConditionKey,
  value: string,
  on: boolean
): FirmConditions {
  const off = new Set(conditions[key]);
  if (on) off.delete(value);
  else off.add(value);
  return { ...conditions, [key]: off };
}

/** 칩 글이다. 걸린 묶음마다 켠 칸을 둘까지 쓰고 나머지는 `외 N`이다. 아무것도 끄지 않았으면 `조건 없음`이다. */
export function conditionsLabel(results: FirmResultsView, conditions: FirmConditions): string {
  if (!narrowed(conditions)) return '조건 없음';
  const values = conditionValues(results);
  return KEYS.flatMap((key) => {
    if (conditions[key].size === 0) return [];
    const on = values[key].filter((value) => !conditions[key].has(value));
    if (on.length === 0) return [`${CONDITION_LEGEND[key]} 없음`];
    return [on.length > 2 ? `${on.slice(0, 2).join(', ')} 외 ${on.length - 2}` : on.join(', ')];
  }).join(' · ');
}
