/**
 * @module 책임: eaT 화면 DOM에서 공고번호-차수 칸과 로그인 업체 칸의 글자를 찾아 읽는 일만 소유한다. eaT 화면이 바뀌면 이 파일의
 * 자리 표만 고친다(ADR 0078 결정 3).
 */
import { readingFromTexts, type EatPageReading } from '../judge/eat-page';

/**
 * 읽는 자리다. eaT는 Nexacro라 화면 글자가 잎 DIV에 남고, 요소 id는 화면 구성 경로(`mainframe.WorkFrame.form…`)다.
 *
 * - 공고번호-차수: 전자입찰 상세의 `edt_elctrnBidNo` 칸(2026-12-06 공개 상세에서 선택·복사되는 글자로 확인).
 * - 로그인 업체: **진짜 eaT 화면에서 아직 확인하지 않은 추정 자리다.** 화면 코드 사본(`EPTM300M02`)은 서명 때 로그인 업체 사업자번호를
 *   `ds_brNo.BRNO` dataset에서 읽고 화면 글자로는 두지 않는다. 그래서 진짜 화면에서는 위쪽 틀의 로그인 정보 칸을 찾아 이 표를
 *   맞춰야 하고, 글자로 없으면 dataset을 읽는 길을 따로 정해야 한다. 가짜 eaT(연습 화면)는 이 표의 자리를 흉내 낸다.
 *
 * id 끝만 맞추는 이유: 같은 칸이 화면마다 앞쪽 틀 경로가 다르게 붙는다(`div_main.form.div_baseInfo1…`).
 */
const SELECTORS = Object.freeze({
  bidNumber: '[id$=".edt_elctrnBidNo"]',
  firmName: '[id$=".sta_loginCnptNm"]',
  businessNumber: '[id$=".sta_loginBrno"]',
});

function textAt(document: Document, selector: string): string | null {
  const element = document.querySelector(selector);
  return element === null ? null : element.textContent;
}

export function readEatPage(document: Document): EatPageReading {
  return readingFromTexts({
    bidNumber: textAt(document, SELECTORS.bidNumber),
    firmName: textAt(document, SELECTORS.firmName),
    businessNumber: textAt(document, SELECTORS.businessNumber),
  });
}
