/**
 * @module 책임: 바닥글·이용약관·개인정보처리방침의 사업자 표시 정보와, 문의 화면들이 함께 쓰는 문의 연락처·상담 시간의 유일한 자리를 둔다.
 *
 * 값은 사장님이 채운다(#486). 모르는 값을 지어 넣지 않고 `null`로 두며, 법정 표시 칸은 `null`을 "입력 필요"로 보인다. 상담 시간처럼
 * 법정 칸이 아닌 것은 `null`이면 줄을 그리지 않는다. 문의 메일·전화·상담 시간이 화면마다 달라지지 않도록 읽는 화면은 모두 이 객체만 읽는다.
 */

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
   * 전화 문의를 받는 시간이다(PDR-0017 결정 6). 법정 표시 칸이 아니라서 비어 있으면 "입력 필요"가 아니라 줄을 그리지 않는다 —
   * `businessFieldText`로 그리지 않는다. 읽는 자리(`/help`, `내 계정` 이용권 줄, 랜딩)는 각 화면이 정한다.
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

/** 비어 있는 칸에 보이는 말이다. 사장님이 값을 채우면 화면에서 사라진다. */
export const MISSING_BUSINESS_FIELD = '입력 필요';

export function businessFieldText(value: BusinessField): string {
  return value ?? MISSING_BUSINESS_FIELD;
}
