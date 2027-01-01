/**
 * @module 책임: 응답의 업체마다 어느 지역과 품목에 드는지, 그 이름과 찾을 때 쓸 글을 한 번만 만들어 붙인다. 거르기와 세우기, 표와 그림은 이 줄을 읽는다(#1676).
 */
import type { OperatorFirmListV1Response, OperatorListedFirm } from '@/api/operator';
import { seatAreaText } from '@/app/(admin)/admin/_utils/seat-names';
import { placeKey, type PlaceItem } from '@/app/(admin)/admin/firms/_utils/firm-list-search';

export interface FirmPlace {
  readonly key: string;
  readonly areaCodeValueId: string | null;
  readonly item: PlaceItem;
  /** `대전 김치류`처럼 지역과 품목을 이은 이름이다. */
  readonly name: string;
}

export interface FirmRow {
  readonly firm: OperatorListedFirm;
  /** 품목이 둘이면 두 곳이다. 비지 않는다. */
  readonly places: readonly FirmPlace[];
  /** 업체 하나를 말할 때의 지역과 품목이다: `대전 김치류·곡류`. */
  readonly placeText: string;
  /** 명단에서 상호를 읽지 못한 업체는 `이름 없는 업체`라고 부른다. */
  readonly name: string;
  readonly nameKey: string;
  /**
   * 낙찰이 참여 업체 평균의 몇 퍼센트인지다. 높은 투찰 때문에 적어 보일 뿐인 업체는 null이다. 평균이 기준보다 작은 업체도 낙찰 한두 건에 크게 흔들려 묶음을
   * 나눌 때처럼 견주지 않는다.
   */
  readonly percent: number | null;
}

/** 시·군·구를 적지 않은 공고에만 넣은 업체다. */
const NO_AREA = '시·군 미표시';
const ITEM_NAME: Partial<Record<PlaceItem, string>> = {
  several: '여러 품목',
  unknown: '품목 미표시'
};

export function itemName(item: PlaceItem): string {
  return ITEM_NAME[item] ?? item;
}

/** 이 목록에는 도 `전체`가 오지 않아, 대전 같은 시의 `전체`를 떼어도 다른 곳과 겹치지 않는다. */
export function areaNames(response: OperatorFirmListV1Response): ReadonlyMap<string, string> {
  return new Map(
    response.areas.map((area) => [area.codeValueId, seatAreaText(area).replace(/ 전체$/u, '')])
  );
}

/** 띄어쓰기와 영문 크기가 달라도 같은 상호로 찾는다. */
export function nameKeyOf(text: string): string {
  return text.replace(/\s+/gu, '').toLowerCase();
}

function itemsOf(firm: OperatorListedFirm): readonly PlaceItem[] {
  return firm.items.kind === 'known' ? firm.items.items : [firm.items.kind];
}

export function firmRows(response: OperatorFirmListV1Response): readonly FirmRow[] {
  const names = areaNames(response);
  const least = Number(response.rule?.minimumAverageAwardCount ?? 0);
  return response.firms.map((firm) => {
    const area = firm.mainAreaCodeValueId;
    const areaName = (area === null ? undefined : names.get(area)) ?? NO_AREA;
    const items = itemsOf(firm);
    return {
      firm,
      places: items.map((item) => ({
        key: placeKey(area, item),
        areaCodeValueId: area,
        item,
        name: `${areaName} ${itemName(item)}`
      })),
      placeText: `${areaName} ${items.map(itemName).join('·')}`,
      name: firm.supplierLabel ?? '이름 없는 업체',
      nameKey: nameKeyOf(firm.supplierLabel ?? ''),
      percent:
        Number(firm.averageAwardCount) < least
          ? null
          : (firm.standing?.awardedPercentOfAverage ?? null)
    };
  });
}

/**
 * 낙찰을 참여 업체 평균과 나란히 그려도 되는지다. 높은 투찰 때문에 적어 보일 뿐이거나 아직 가를 수 없는 업체는 평균을 글로만 적는다. 기준을 정하지 않았으면
 * 가른 적이 없으므로 모두 나란히 그린다.
 */
export function comparesToAverage(firm: OperatorListedFirm): boolean {
  return firm.standing === null || firm.standing.awardedPercentOfAverage !== null;
}
