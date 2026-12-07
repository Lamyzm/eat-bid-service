/**
 * @module 책임: 확장 시험이 eaT 판정·넣은 금액 해석에 쓰는 `ds_eftInfo` 표본(개인정보를 지운 실측 셋과 합성 하나)을 소유한다.
 *
 * eaT 공고 상세(`selectBidDtl.do`, `DO_EFT_YN=N`) 응답의 `ds_eftInfo` 한 행 표본이다. 열 이름과 판정 값은 2026-12-06 로그인한 진짜
 * eaT를 조회만 해서 뜬 것이다(저장소 밖 `eat-capture/snapshots/detail-response-shape.json`·`eligibility-verdicts.json`).
 *
 * 개인정보를 지웠다: 서명 id(`SGNNG_ID`), 보증서 번호(`INSRNC_SCRTS_NO`), 업체 코드(`SPLR_CNPT_CD`), 등록·고친 사람 id, 입찰 id는
 * 가짜 값이다. 넣은 공고 표본(`submitted`)만은 실측이 없어(그 업체가 넣은 공고가 아직 없었다) 같은 열에 금액만 채운 합성 행이다 —
 * 진짜 넣은 공고를 처음 열면 이 표본을 실측으로 바꾼다.
 */
type EftInfoRow = Readonly<Record<string, string | number | null>>;

const REDACTED: EftInfoRow = {
  FRST_REG_DT: null,
  FRST_RGTR_ID: 'redacted',
  SUCBID_YMD: null,
  SGNNG_ID: null,
  EFT_STAT_NM: null,
  LAST_CHG_DT: null,
  EFT_NO: null,
  LAST_CHGR_ID: 'redacted',
  INSRNC_SCRTS_NO: null,
  CTRT_UPR_REG_YN: 'N',
  BID_CNT: 0,
  USE_YN: 'Y',
  ELCTRN_BID_ID: 'redacted',
  SPLR_CNPT_CD: '000000',
  CTRT_UPR: null,
  EFT_DT: null,
};

export const EFT_INFO_SAMPLES = {
  /** 진행중·참여 가능·안 넣음(E261202-706533-0). */
  open: { ...REDACTED, BID_ABLE_YN: 'Y', BID_LIMIT_RES: '', EFT_STAT_CD: '000', EFT_ALL_AMT: null },
  /** 진행중·참여 대상 아님(105건 중 하나, E261204-706627-0). */
  notEligible: { ...REDACTED, BID_ABLE_YN: 'N', BID_LIMIT_RES: '입찰 참여 대상이 아닙니다.', EFT_STAT_CD: '000', EFT_ALL_AMT: null },
  /** 개찰된 공고(E261125-706411-0). 마감 뒤에도 금액 칸은 켜져 있었다. */
  closed: { ...REDACTED, BID_ABLE_YN: 'N', BID_LIMIT_RES: '진행중 일 때만 입찰가능합니다.', EFT_STAT_CD: '000', EFT_ALL_AMT: null },
  /**
   * 합성: 넣은 공고. 숫자 형 열은 Dataset이 자바스크립트 숫자로 줄 수 있어 숫자로 둔다(글자로 와도 읽는다). 넣은 뒤 상태 코드는
   * 실측하지 못해 비워 둔다 — 확장은 이 코드를 읽지 않는다.
   */
  submitted: { ...REDACTED, BID_ABLE_YN: 'Y', BID_LIMIT_RES: '', EFT_STAT_CD: null, EFT_ALL_AMT: 3532994 },
} as const satisfies Record<string, EftInfoRow>;
