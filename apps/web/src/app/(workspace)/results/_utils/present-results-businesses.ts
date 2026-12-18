/**
 * @module 책임: 결과 두 탭이 함께 쓰는 사업장 차례(id·이름·값 받는지)와 사업장 고르기 칩의 글을 등록 사업장 목록과 이용권 판정에서
 * 만든다. 이름은 eaT 명단에서 관측한 상호이고, 없으면 등록 순서의 `N번 사업장`이다 — 넣을 공고·공고 상세와 같은 이름이라야 사장님이
 * 어느 사업장인지 맞춘다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

export interface ResultsBusiness {
  readonly id: string;
  readonly name: string;
  /** 이 사업장이 지금 eatbid 값을 받는가. 계정 이용권을 못 읽었으면 null이고, 칩은 값 받는 곳을 세지 않는다. */
  readonly receivesValue: boolean | null;
}

export function presentResultsBusinesses(
  listed: MyBusinessesV1Response | null,
  /** 사업장 목록을 못 읽었을 때만 쓰는 차례다(장부가 다룬 이어진 사업장). */
  fallbackIds: readonly string[],
  /**
   * 계정 이용권이 지금 살아 있는가(준비 상태의 `pass.state === 'active'`). 못 읽었으면 null이다. 이용권 계정의 등록 사업장은 모두 자기 값을
   * 받고 계정 안에서 빼거나 고르지 않으므로(ADR 0118 결정 1) 사업장마다의 판정이 이 하나로 정해진다.
   */
  passActive: boolean | null
): readonly ResultsBusiness[] {
  // 원본 업체로 이어진 사업장만 고르기와 사업장 칸에 둔다. eaT 명단에 아직 나오지 않은 사업장은 장부 줄이 없어 고르면 늘 빈 목록이고,
  // 그런 사업장 하나 때문에 사업장이 하나뿐인 계정에 사업장 칸이 서면 모든 줄이 같은 이름이다. 이름 순번은 등록 순서 그대로 둔다.
  if (listed === null)
    return fallbackIds.map((id, index) => ({
      id,
      name: `${index + 1}번 사업장`,
      receivesValue: passActive
    }));
  return listed.businesses.flatMap((business, index) =>
    business.supplier.kind === 'linked'
      ? [
          {
            id: business.businessId,
            name: business.supplierLabel ?? `${index + 1}번 사업장`,
            receivesValue: passActive
          }
        ]
      : []
  );
}

/**
 * 사업장 고르기 칩의 글이다(core9 `사업장 12곳 · 값 받는 곳 3곳`, 고르면 `사업장 1 · 값 받는 곳`). 값 받는지 모르는 사업장이 하나라도
 * 있으면 세지 않고 `사업장 N곳`만 둔다 — 모르는 것을 0곳으로 말하지 않는다.
 */
export function businessChipLabel(
  businesses: readonly ResultsBusiness[],
  picked: ResultsBusiness | null
): string {
  if (picked !== null) {
    if (picked.receivesValue === null) return picked.name;
    return `${picked.name} · ${picked.receivesValue ? '값 받는 곳' : '값 안 받는 곳'}`;
  }
  const all = `사업장 ${formatCount(businesses.length, '곳')}`;
  if (businesses.some((business) => business.receivesValue === null)) return all;
  const receiving = businesses.filter((business) => business.receivesValue === true).length;
  return `${all} · 값 받는 곳 ${formatCount(receiving, '곳')}`;
}

/**
 * 좁은 칸에 보일 업체 이름이다. 법인 꼴 앞머리(`농업회사법인`·`주식회사`·`(주)`·`유한회사`)를 떼어 이름의 몸이 먼저 보이게 한다 — 사업장
 * 10곳이 모두 `농업회사법인 주식회사 …`로 잘리면 어느 사업장인지 가릴 수 없다(#925 리뷰). 전체 이름은 칸의 `title`과 낭독에 둔다.
 */
export function shortFirmName(name: string): string {
  const short = name
    .replace(/^(?:\s*(?:농업회사법인|영농조합법인|주식회사|유한회사|\(주\)|㈜))+\s*/u, '')
    .trim();
  return short === '' ? name : short;
}

export function businessNameOf(
  businesses: readonly ResultsBusiness[]
): (businessId: string) => string {
  const names = new Map(businesses.map((business) => [business.id, business.name]));
  return (businessId) => names.get(businessId) ?? '사업장';
}
