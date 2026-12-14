/**
 * @module 책임: 조건 건수 응답과 사업장·지역 차례를 조건 판 세 묶음(사업장·지역·품목)의 줄로 바꾼다. 넣을 지역을 아직 정하지 않은 사업장은
 * 사업장 묶음 아래쪽에 두고 `지역 미정` 표지를 붙인다 — 그 사업장은 값이 나오지 않아 고를 까닭이 적고, 묶음을 따로 두면 사장님이 묶음 이름을 읽어야 한다.
 *
 * 칸 옆 숫자는 서버가 그 축만 뺀 나머지 조건으로 센 "그 칸에 걸리는 공고 수"다(03-work §3.2 ②). 막는 칸은 누르면 목록이 0건이 되는 칸
 * 하나뿐이라 누른 뒤 건수(`resultCount`)를 함께 낸다. 묶음 안은 합집합이라 0건 판정만은 칸 숫자로 정확히 셀 수 있다 — 켠 칸을 끄면 남는
 * 켠 칸들의 숫자가 모두 0일 때만, 꺼진 칸을 켜면 지금 목록과 그 칸이 모두 0일 때만 0건이다. 그 밖의 건수는 셀 수 없어 0 아닌 표지로 둔다.
 */
import { AUCTION_ITEM_ATOMS, type AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';
import type { MyBidBoardFacetsV1Response } from '@eatbid/contracts/api/v1/me';

import type { WorkBoardConditions } from '@/api/account';
import type { ConditionGroupView, ConditionRowView } from '@/shared/ui/condition-panel';

import type { WorkArea, WorkBusiness } from '@/app/(workspace)/work/_utils/present-work-businesses';

export type ConditionGroupId = 'business' | 'area' | 'item';

/** 조건 판 한 줄이다. `areaUnset`이면 이름 옆에 `지역 미정` 표지가 붙는다(표지 그리기는 부품 몫). */
export interface WorkConditionRow extends ConditionRowView {
  readonly label: string;
  readonly areaUnset: boolean;
}

export interface WorkConditionGroup extends ConditionGroupView {
  readonly id: ConditionGroupId;
  readonly rows: readonly WorkConditionRow[];
}

export interface WorkFacetsInput {
  readonly facets: MyBidBoardFacetsV1Response | null;
  readonly businesses: readonly WorkBusiness[];
  readonly areas: readonly WorkArea[];
  readonly conditions: WorkBoardConditions;
}

interface Cell {
  readonly value: string;
  readonly label: string;
  /** 숫자를 못 읽었으면 null이다. 그 칸은 막지 않는다. */
  readonly count: number | null;
  readonly areaUnset?: boolean;
}

/** 숫자를 못 읽은 칸은 막지 않는다 — 셀 수 없는 것을 0건이라 단정해 누름을 막으면 고를 수 있는 조건을 잃는다. */
function rowsOf(cells: readonly Cell[], selected: readonly string[], total: number | null) {
  const on = new Set(selected.length === 0 ? cells.map((cell) => cell.value) : selected);
  return cells.map((cell): WorkConditionRow => {
    const checked = on.has(cell.value);
    const othersOn = cells.filter((other) => other.value !== cell.value && on.has(other.value));
    const known =
      cell.count !== null && total !== null && othersOn.every((other) => other.count !== null);
    const empty = checked
      ? othersOn.every((other) => other.count === 0)
      : total === 0 && cell.count === 0;
    return {
      value: cell.value,
      label: cell.label,
      count: cell.count ?? 0,
      resultCount: known && empty ? 0 : 1,
      checked,
      areaUnset: cell.areaUnset ?? false
    };
  });
}

function countMap<Key extends string>(entries: readonly { key: Key; count: number }[] | null) {
  return entries === null ? null : new Map(entries.map((entry) => [entry.key, entry.count]));
}

export function presentFacets(input: WorkFacetsInput): readonly WorkConditionGroup[] {
  const { facets, businesses, areas, conditions } = input;
  const total = facets?.total ?? null;
  const byBusiness = countMap(
    facets?.byBusiness.map((entry) => ({ key: entry.businessId, count: entry.count })) ?? null
  );
  const byArea = countMap(
    facets?.byArea.map((entry) => ({ key: entry.eligibilityAreaId, count: entry.count })) ?? null
  );
  const byItem = countMap<AuctionItemAtom>(
    facets?.byItem.map((entry) => ({ key: entry.item, count: entry.count })) ?? null
  );
  // 지역 미정 사업장은 아래쪽이다. 같은 갈래 안은 사업장 차례 그대로다.
  const ordered = [
    ...businesses.filter((business) => business.receiving),
    ...businesses.filter((business) => !business.receiving)
  ];
  const businessCells = ordered.map((business) => ({
    value: business.id,
    label: business.name,
    // 칸이 응답에 없으면 그 사업장에 걸리는 공고가 없는 것이다(서버는 계정 사업장을 모두 싣는다).
    count: byBusiness === null ? null : (byBusiness.get(business.id) ?? 0),
    areaUnset: !business.receiving
  }));
  const groups: WorkConditionGroup[] = [
    {
      id: 'business',
      legend: '사업장',
      kind: 'checkbox',
      rows: rowsOf(businessCells, conditions.businessIds, total)
    }
  ];
  groups.push({
    id: 'area',
    legend: '지역',
    kind: 'checkbox',
    rows: rowsOf(
      areas.map((area) => ({
        value: area.id,
        label: area.name,
        count: byArea === null ? null : (byArea.get(area.id) ?? 0)
      })),
      conditions.eligibilityAreaIds,
      total
    )
  });
  groups.push({
    id: 'item',
    legend: '품목',
    kind: 'checkbox',
    rows: rowsOf(
      AUCTION_ITEM_ATOMS.map((item) => ({
        value: item,
        label: item,
        count: byItem === null ? null : (byItem.get(item) ?? 0)
      })),
      conditions.items,
      total
    )
  });
  return groups;
}
