/**
 * @module 책임: 조건 단추 글(`사업장 N곳 · 값 받는 곳 M곳 · 김해시, 양산시 외 1`)과 조건이 걸렸는지, 판 아래 건수 글을 만든다.
 */
import type { WorkBoardConditions } from '@/api/account';
import { formatCount } from '@/shared/lib/number-format';

import type { WorkArea, WorkBusiness } from '@/app/(workspace)/work/_utils/present-work-businesses';

export interface ConditionSummary {
  readonly label: string;
  readonly applied: boolean;
  readonly footer: string;
}

/** 묶음마다 둘까지 이름을 쓰고 나머지는 `외 N`이다. 모두 고른 묶음은 글에 넣지 않는다. */
function names(chosen: readonly string[]): string {
  if (chosen.length <= 2) return chosen.join(', ');
  return `${chosen.slice(0, 2).join(', ')} 외 ${chosen.length - 2}`;
}

export function presentConditionSummary(input: {
  readonly conditions: WorkBoardConditions;
  readonly businesses: readonly WorkBusiness[];
  readonly areas: readonly WorkArea[];
  /** 조건 건수의 전체 수. 못 읽었으면 null이다. */
  readonly total: number | null;
}): ConditionSummary {
  const { conditions, businesses, areas } = input;
  const chosen = new Set(conditions.businessIds);
  const shown =
    chosen.size === 0 ? businesses : businesses.filter((business) => chosen.has(business.id));
  const receiving = shown.filter((business) => business.receiving).length;
  const areaNames = areas
    .filter((area) => conditions.eligibilityAreaIds.includes(area.id))
    .map((area) => area.name);
  const parts = [
    `사업장 ${formatCount(shown.length, '곳')} · 값 받는 곳 ${formatCount(receiving, '곳')}`,
    names(areaNames),
    names(conditions.items)
  ].filter((part) => part.length > 0);
  return {
    label: parts.join(' · '),
    applied: chosen.size > 0 || areaNames.length > 0 || conditions.items.length > 0,
    footer:
      input.total === null ? '조건에 맞는 공고' : `조건에 맞는 공고 ${formatCount(input.total)}`
  };
}
