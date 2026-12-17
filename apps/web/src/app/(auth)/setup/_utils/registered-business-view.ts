/** @module 책임: 등록 사업자 응답을 화면 문구로 옮기고 입력 사업자번호를 계약 command로 검증한다. */
import {
  registerMyBusinessCommandSchema,
  type RegisteredBusiness
} from '@eatbid/contracts/api/v1/me';

// 표기 규칙은 결정 화면의 내 투찰 선택도 같이 쓰므로 shared에 하나만 둔다. 이 route의 소비자는 그대로 둔다.
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

export { businessNumberDisplay };

/**
 * "아직 원본에서 관측되지 않았다"를 "참여 기록이 없다"로 바꿔 말하지 않는다. 자료 없음과 미참여는 다른
 * 사실이고, 같은 번호를 원본이 나중에 관측하면 같은 등록이 저절로 연결된다(ADR 0032 §7).
 */
/**
 * 원본 개찰 명단에서 그 업체가 가장 최근에 쓴 이름이다. 번호만 보이면 어느 업체인지 알 수 없다(EAT-338). 옛 server가
 * 이름을 싣지 않았으면(`undefined`) 아무것도 보이지 않는다. 연결된 업체인데 원본에 이름이 없으면 그렇다고 말한다.
 * 아직 연결되지 않은 번호는 이름이 없는 것이 당연하므로 이름 자리를 비운다 — `업체 이름 없음`이 번호 앞에 서면 처음 등록한
 * 사장님이 번호를 잘못 넣었다고 읽는다(#1065). 까닭은 바로 아래 상태 표지가 말한다.
 */
export function businessNameText(business: RegisteredBusiness): string | null {
  if (business.supplierLabel === undefined) return null;
  if (business.supplierLabel !== null) return business.supplierLabel;
  return business.supplier.kind === 'linked' ? '업체 이름 없음' : null;
}

/** 읽기 도구가 부르는 이름이다. 업체명이 있으면 번호 앞에 둔다. */
export function businessAccessibleName(business: RegisteredBusiness): string {
  const name = businessNameText(business);
  const number = businessNumberDisplay(business.businessNumber);
  return name === null ? `등록 사업자 ${number}` : `등록 사업자 ${name} ${number}`;
}

/** 사업장 표 `투찰 기록` 칸의 짧은 값이다. 칸 머리가 `투찰 기록`이라 주어를 빼고 상태만 쓴다. 뜻은 위 긴 글과 같다. */
export function supplierStatusShort(business: RegisteredBusiness): string {
  switch (business.supplier.kind) {
    case 'linked':
      return '찾았어요';
    case 'unobserved':
      return '아직 못 찾았어요';
    case 'evidence-conflict':
      return '담당자가 확인하고 있어요';
  }
}

/**
 * 표와 카드의 사업장 이름이다. eaT 명단의 상호가 없으면 등록 순서의 `N번 사업장`이다 — 넣을 공고·결과·성적이 같은 이름을 쓰므로 그 화면의
 * `N번 사업장`이 어느 사업자번호인지 여기서 맞춘다(#1065 B12).
 */
export function businessListName(business: RegisteredBusiness, index: number): string {
  return business.supplierLabel ?? `${index + 1}번 사업장`;
}

export type BusinessNumberCheck =
  | { readonly ok: true; readonly businessNumber: string }
  | { readonly ok: false; readonly message: string };

/**
 * 입력 검증의 권위는 계약 command 하나다. 화면이 자체 정규식을 만들면 서버가 받는 값과 화면이 통과시킨
 * 값이 갈라진다. 이 검사는 오타를 거를 뿐 실재하는 사업자인지도, 그 주인이 사용자인지도 말하지 않는다.
 */
export function checkBusinessNumberInput(value: string): BusinessNumberCheck {
  const parsed = registerMyBusinessCommandSchema.safeParse({ businessNumber: value.trim() });
  if (parsed.success) return { ok: true, businessNumber: parsed.data.businessNumber };
  return { ok: false, message: '숫자 열 자리 사업자등록번호를 확인해 주세요.' };
}
