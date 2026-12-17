/**
 * @module 책임: 등록 사업장 목록과 넣을 공고 응답의 사업장 지역을 합쳐, 조건 판과 값 칸이 함께 쓰는 사업장 차례(이름·값을 받는지)와
 * 조건 판의 참가제한지역 목록을 만든다.
 *
 * 이름은 eaT 명단에서 관측한 상호이고, 없으면 등록 순서의 `N번 사업장`이다 — 위 줄의 확인 중 안내와 같은 이름이라야 고객이 어느 사업장인지
 * 맞춘다. 사업장 목록을 못 읽었으면 응답의 사업장 지역 순서(등록 순)로 센다.
 */
import type { BidBoardBusinessAreaWire, RegisteredBusiness } from '@eatbid/contracts/api/v1/me';

export interface WorkBusiness {
  readonly id: string;
  readonly name: string;
  /** 넣을 지역을 아는 사업장이다. 지역을 아직 정하지 않은 사업장은 값이 나오지 않는다(서버 값 칸 `not-receiving`, 화면 표지 `지역 미정`). */
  readonly receiving: boolean;
}

export interface WorkArea {
  readonly id: string;
  readonly name: string;
}

export function presentWorkBusinesses(
  listed: readonly RegisteredBusiness[] | null,
  areas: readonly BidBoardBusinessAreaWire[]
): readonly WorkBusiness[] {
  const sourceOf = new Map(areas.map((area) => [area.registeredBusinessId, area.source]));
  const ordered =
    listed ?? areas.map((area) => ({ businessId: area.registeredBusinessId, supplierLabel: null }));
  return ordered.map((business, index) => ({
    id: business.businessId,
    name: business.supplierLabel ?? `${index + 1}번 사업장`,
    receiving: (sourceOf.get(business.businessId) ?? 'unset') !== 'unset'
  }));
}

/** 사업장 지역을 합친 참가제한지역이다. 같은 코드는 한 번만, 이름 차례로 둔다. 이름을 관측하지 못한 코드는 코드 글로 부른다. */
export function presentWorkAreas(areas: readonly BidBoardBusinessAreaWire[]): readonly WorkArea[] {
  const byId = new Map<string, WorkArea>();
  for (const business of areas) {
    for (const area of business.eligibilityAreas) {
      byId.set(area.codeValueId, {
        id: area.codeValueId,
        name: area.label ?? `지역 코드 ${area.code}`
      });
    }
  }
  return [...byId.values()].toSorted((left, right) => left.name.localeCompare(right.name, 'ko'));
}
