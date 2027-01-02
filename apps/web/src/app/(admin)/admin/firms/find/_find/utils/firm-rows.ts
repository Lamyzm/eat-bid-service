/**
 * @module 책임: 응답의 업체마다 어느 지역과 품목에 드는지, 그 이름과 찾을 때 쓸 글을 한 번만 만들어 붙인다. 거르기와 세우기, 표와 그림은 이 줄을 읽는다(#1676).
 */
import type { OperatorFirmListV1Response, OperatorListedFirm } from '@/api/operator';
import { UNNAMED_FIRM } from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import {
  areaNames,
  firmPlaces,
  type FirmPlace
} from '@/app/(admin)/admin/firms/_listed-firm/utils/place';

import type { Contacts, FirmContact } from './contacts';

export interface FirmRow {
  readonly firm: OperatorListedFirm;
  /** 연락한 적도, 연락할 날도 없으면 null이다. 통화 목록을 읽지 못했을 때도 null이다. */
  readonly contact: FirmContact | null;
  /** 전화번호가 하나라도 적힌 업체다. 번호 목록을 읽지 못했으면 모두 false다. */
  readonly hasPhone: boolean;
  /** 품목이 둘이면 두 곳이다. 비지 않는다. */
  readonly places: readonly FirmPlace[];
  /** 업체 하나를 말할 때의 지역과 품목이다: `대전 김치류·곡류`. */
  readonly placeText: string;
  /** `placeText`의 두 쪽이다. 좁은 칸은 그 사이에서 줄을 바꾼다. */
  readonly areaText: string;
  readonly itemText: string;
  /** 명단에서 상호를 읽지 못한 업체는 `이름 없는 업체`라고 부른다. */
  readonly name: string;
  readonly nameKey: string;
  /**
   * 낙찰이 참여 업체 평균의 몇 퍼센트인지다. 높은 투찰 때문에 적어 보일 뿐인 업체는 null이다. 평균이 기준보다 작은 업체도 낙찰 한두 건에 크게 흔들려 묶음을
   * 나눌 때처럼 견주지 않는다.
   */
  readonly percent: number | null;
}

/** 띄어쓰기와 영문 크기가 달라도 같은 상호로 찾는다. */
export function nameKeyOf(text: string): string {
  return text.replace(/\s+/gu, '').toLowerCase();
}

export function firmRows(
  response: OperatorFirmListV1Response,
  contacts: Contacts | null,
  phoneHolders: ReadonlySet<string> | null
): readonly FirmRow[] {
  const names = areaNames(response.areas);
  const least = Number(response.rule?.minimumAverageAwardCount ?? 0);
  return response.firms.map((firm) => {
    const { places, area, items, text } = firmPlaces(firm, names);
    return {
      firm,
      contact: contacts?.get(firm.supplierPartyId) ?? null,
      hasPhone: phoneHolders?.has(firm.supplierPartyId) ?? false,
      places,
      placeText: text,
      areaText: area,
      itemText: items,
      name: firm.supplierLabel ?? UNNAMED_FIRM,
      nameKey: nameKeyOf(firm.supplierLabel ?? ''),
      percent:
        Number(firm.averageAwardCount) < least
          ? null
          : (firm.standing?.awardedPercentOfAverage ?? null)
    };
  });
}
