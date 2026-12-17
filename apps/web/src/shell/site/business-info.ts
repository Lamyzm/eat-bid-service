/**
 * @module 책임: 바닥글·이용약관·개인정보처리방침의 사업자 표시 정보와, 문의 화면들이 함께 쓰는 문의 연락처·상담 시간의 유일한 자리를 두고,
 * 아직 비어 있는 법정 표시 칸이 어느 일을 기다리는지 한곳에 적는다.
 *
 * 값은 사장님이 채운다(#486). 모르는 값을 지어 넣지 않고 `null`로 둔다. 비어 있는 칸은 손님 화면에 그리지 않는다 — "입력 필요" 같은
 * 자리 글이 손님에게 보이면 준비 안 된 사이트로 읽힌다(#709). 대신 빈 법정 칸은 `PENDING_LEGAL_FIELDS`에 기다리는 issue와 함께 적고,
 * 시험이 그 목록과 실제 빈칸이 어긋나지 않게 지킨다. 그래서 칸이 조용히 잊히지 않는다.
 */

import { FTC_BUSINESS_INFO_BASE } from '@/shared/lib/external-urls';

/** 화면에 내는 사업자 정보 한 칸이다. 아직 정하지 않은 값은 `null`이다. */
export type BusinessField = string | null;

export interface BusinessInfo {
  /** 상호(법인명 또는 개인사업자 상호). */
  readonly companyName: BusinessField;
  readonly representative: BusinessField;
  /** 사업자등록번호. `000-00-00000` 꼴로 적는다. */
  readonly registrationNumber: BusinessField;
  /** 통신판매업 신고번호. 신고 대상이 아니면 그 사실을 문장으로 적는다. */
  readonly mailOrderNumber: BusinessField;
  readonly address: BusinessField;
  /** 문의 메일. 바닥글과 개인정보 보호책임자 연락처가 같은 주소를 쓴다. */
  readonly contactEmail: BusinessField;
  readonly contactPhone: BusinessField;
  /** 호스팅 서비스 제공자 상호(전자상거래법 시행령 제11조의4). 직접 운영하는 서버면 자기 상호를 적는다. */
  readonly hostingProvider: BusinessField;
  /** 개인정보 보호책임자의 이름 또는 직책. */
  readonly privacyOfficer: BusinessField;
  /**
   * 전화 문의를 받는 시간이다(PDR-0017 결정 6). 법정 표시 칸이 아니다. 읽는 자리(`/help`, `내 계정` 이용권 줄, 랜딩)는 각 화면이 정한다.
   */
  readonly supportHours: BusinessField;
}

export const businessInfo: BusinessInfo = {
  companyName: null,
  representative: null,
  registrationNumber: null,
  mailOrderNumber: null,
  address: null,
  contactEmail: null,
  contactPhone: null,
  hostingProvider: null,
  privacyOfficer: null,
  // 추천안 채택(사장님 2026-12-11, #678).
  supportHours: '평일 09:00~18:00'
};

/** 전자상거래법 제10조·시행령 제11조의4와 개인정보 보호법 제30조가 공개하라는 칸이다. 상담 시간은 들지 않는다. */
export type LegalBusinessField = Exclude<keyof BusinessInfo, 'supportHours'>;

/** 빈 법정 칸이 기다리는 일이다. `issue`는 이 저장소 GitHub issue 번호다. */
export interface PendingLegalField {
  readonly issue: number;
  readonly waiting: string;
}

/**
 * 아직 비어 있는 법정 칸과 그 칸이 기다리는 issue다. 칸을 채우면 여기서 지운다 — 시험이 빈칸과 이 목록이 같은지 본다.
 *
 * 숨긴 칸이 정당한 것은 "다 채우기 전에는 돈을 받지 않는다"는 문턱 때문이다. 그 문턱은 아직 코드에 없다 — 청구 발행(#671)이
 * `legalDisplayGaps()`가 비어 있지 않으면 발행을 막아야 하고, #671 끝 조건에 적어 두었다(미구현).
 */
export const PENDING_LEGAL_FIELDS: Readonly<
  Partial<Record<LegalBusinessField, PendingLegalField>>
> = {
  companyName: { issue: 685, waiting: '사업자등록' },
  representative: { issue: 685, waiting: '사업자등록' },
  registrationNumber: { issue: 685, waiting: '사업자등록' },
  address: { issue: 685, waiting: '사업자등록' },
  mailOrderNumber: {
    issue: 665,
    waiting: '과세 유형 확인 — 간이과세자면 신고 면제 문장, 일반과세자면 신고번호'
  },
  contactEmail: { issue: 685, waiting: '공개 문의 메일 정하기' },
  contactPhone: { issue: 685, waiting: '사업자등록' },
  hostingProvider: { issue: 685, waiting: '사업자등록' },
  privacyOfficer: { issue: 685, waiting: '사업자등록' }
};

const LEGAL_FIELDS: readonly LegalBusinessField[] = [
  'companyName',
  'representative',
  'registrationNumber',
  'mailOrderNumber',
  'address',
  'contactEmail',
  'contactPhone',
  'hostingProvider',
  'privacyOfficer'
];

/** 비어 있는 법정 칸이다. 빈 배열이어야 사업자 표시가 다 갖춰진 것이다. */
export function legalDisplayGaps(info: BusinessInfo = businessInfo): readonly LegalBusinessField[] {
  return LEGAL_FIELDS.filter((field) => info[field] === null);
}

/**
 * 공정거래위원회 사업자정보 공개 페이지다(#709). 사업자등록번호가 있어야 그 사업자의 통신판매업 신고 정보를 연다.
 * 번호가 없으면 링크를 그리지 않는다.
 */
export function ftcBusinessInfoUrl(registrationNumber: BusinessField): string | null {
  if (registrationNumber === null) return null;
  const digits = registrationNumber.replaceAll(/\D/g, '');
  return `${FTC_BUSINESS_INFO_BASE}${digits}`;
}
