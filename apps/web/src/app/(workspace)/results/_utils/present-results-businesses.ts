/**
 * @module 책임: 결과 두 탭이 함께 쓰는 사업장 차례(id·이름)를 등록 사업장 목록에서 만든다. 이름은 eaT 명단에서 관측한 상호이고, 없으면
 * 등록 순서의 `N번 사업장`이다 — 넣을 공고·공고 상세와 같은 이름이라야 사장님이 어느 사업장인지 맞춘다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

export interface ResultsBusiness {
  readonly id: string;
  readonly name: string;
}

export function presentResultsBusinesses(
  listed: MyBusinessesV1Response | null,
  fallbackIds: readonly string[]
): readonly ResultsBusiness[] {
  const ordered =
    listed?.businesses ?? fallbackIds.map((businessId) => ({ businessId, supplierLabel: null }));
  return ordered.map((business, index) => ({
    id: business.businessId,
    name: business.supplierLabel ?? `${index + 1}번 사업장`
  }));
}

export function businessNameOf(
  businesses: readonly ResultsBusiness[]
): (businessId: string) => string {
  const names = new Map(businesses.map((business) => [business.id, business.name]));
  return (businessId) => names.get(businessId) ?? '사업장';
}
