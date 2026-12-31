/**
 * @module 책임: 가짜 eaT와 가짜 Server로 패널의 상태 하나하나를 여는 조건(화면 주소, Server 스위치)을 소유한다. 화면을 찍는 시험
 * (`panel-shots.spec.ts`)과 손으로 눌러 보는 실행기(`open-fake.mjs`)가 같은 목록을 쓴다. 업체와 공고번호는 모두 지어낸 것이다.
 */
import { businessNumber } from "./fake-accounts.mjs";

const HAEDEUL = { firm: "해들푸드", brno: "900-00-00016", bidNo: "E261204-702470-0" };
const YEOUBI = { firm: "(주)여우비축산", brno: "900-00-00035" };
const notice = (bidNo) => ({ ...HAEDEUL, bidNo });

/** 확정 시안(PDR-0047)의 공고와 사업장이다. 번호는 `fake-accounts.mjs`의 등록 순서를 따른다. */
const OPEN = "E261231-000001-0";
const seat = (firm, order, bidNo = OPEN, base = "5680000") => ({ firm, brno: businessNumber(order).replace(/^(\d{3})(\d{2})/u, "$1-$2-"), bidNo, base });
const BARO = seat("바로유통", 10);
const GANA = seat("가나푸드", 1);
const firms = (count) => [`/__firms?count=${count}`];
const submitted = (amount) => ({ submitted: amount, able: "N", reason: "이미 응찰하셨습니다." });

/** @typedef {{ name: string, label: string, step?: string, eat: Record<string, string>, ready: string, text?: string, control?: string[], testOnly?: boolean }} PanelState */

/**
 * 확정 시안의 상태다. `name`의 뒷말이 시안의 상태 이름이고, `step`은 화면을 연 뒤 사람이 할 일이다. `control`은 열기 전에 켤 가짜 Server 스위치이고
 * 닫은 뒤에는 `/__reset`과 `/login`으로 되돌린다.
 * @type {readonly PanelState[]}
 */
export const CONFIRMED_STATES = [
  { name: "01-ten", label: "사업장 10곳", eat: BARO, ready: "panel-past-summary", control: firms(10) },
  { name: "02-ten-firms", label: "사업장 펼침", step: "넣음 9곳을 누른다", eat: BARO, ready: "panel-past-summary", control: firms(10) },
  { name: "03-ten-past", label: "지난 낙찰 펼침", step: "이 학교 지난 낙찰을 누른다", eat: BARO, ready: "panel-past-summary", control: firms(10) },
  { name: "04-ten-year", label: "최근 1년 펼침", step: "최근 1년을 누른다", eat: BARO, ready: "panel-past-summary", control: firms(10) },
  { name: "05-fourteen", label: "사업장 14곳", eat: seat("보름미트", 11), ready: "panel-past-summary", control: firms(14) },
  { name: "06-fourteen-firms", label: "사업장 14곳 펼침", step: "넣음 11곳을 누른다", eat: seat("보름미트", 11), ready: "panel-past-summary", control: firms(14) },
  { name: "07-three", label: "사업장 3곳", eat: seat("큰들유통", 3), ready: "panel-past-summary", control: firms(3) },
  { name: "08-one", label: "사업장 1곳", eat: seat("소담푸드", 1), ready: "panel-past-summary", control: firms(1) },
  { name: "09-put", label: "금액 칸에 넣은 뒤", step: "금액 칸에 넣기를 누른다", eat: BARO, ready: "panel-past-summary", control: firms(10) },
  { name: "10-off", label: "eaT 금액 칸이 추천과 다름", step: "넣은 뒤 가짜 eaT의 금액을 5,130,000으로 고친다", eat: BARO, ready: "panel-past-summary", control: firms(10) },
  { name: "11-in", label: "이미 넣음, 추천 그대로", eat: { ...seat("고운축산", 5), ...submitted("5142786") }, ready: "panel-past-summary", control: firms(10) },
  { name: "12-in2", label: "이미 넣음, 추천과 다르게", eat: { ...seat("마루식품", 4), ...submitted("5158122") }, ready: "panel-past-summary", control: firms(10) },
  { name: "13-inq", label: "이미 넣음, 금액 모름", eat: { ...seat("마루식품", 4), able: "N", reason: "이미 응찰하셨습니다." }, ready: "panel-past-summary", control: firms(10) },
  { name: "14-wait", label: "계산 전", eat: seat("가나푸드", 1, "E261231-000002-0", "5513000"), ready: "panel-past", control: firms(10) },
  { name: "15-no88", label: "하한율 88%", eat: seat("다솜푸드", 7, "E261231-000003-0", "2979000"), ready: "panel-past", control: firms(10) },
  { name: "16-in88", label: "하한율 88%, 넣은 뒤", eat: { ...seat("가나푸드", 1, "E261231-000003-0", "2979000"), ...submitted("2604004") }, ready: "panel-past-summary", control: firms(10) },
  { name: "17-nopass", label: "이용권 없음", eat: BARO, ready: "panel-past", control: [...firms(10), "/__pass?state=none"] },
  { name: "18-done", label: "개찰 결과", eat: { ...seat("바로유통", 10, "E261231-000004-0") }, ready: "panel-track", control: firms(10) },
  { name: "19-none", label: "공고를 열지 않음", eat: { ...GANA, screen: "list" }, ready: "panel-today-list", control: firms(10) },
  { name: "20-eat", label: "eaT 로그인 전", eat: { firm: "none", brno: "none", bidNo: OPEN }, ready: "panel-today-list", control: firms(10) },
  { name: "21-login", label: "eatbid 로그인 전", eat: BARO, ready: "panel-message", text: "eatbid 로그인이 필요해요", control: ["/logout"] },
  { name: "22-unreg", label: "등록 안 된 사업장", eat: { firm: "가람미트", brno: "123-45-67890" }, ready: "panel-today-list", control: firms(10) },
];

/**
 * 시안에 그림이 없는 상태다. 같은 판과 낱말로 그렸는지 따로 본다.
 * @type {readonly PanelState[]}
 */
export const UNDRAWN_STATES = [
  { name: "30-two-firms", label: "사업장 2곳", eat: HAEDEUL, ready: "panel-past-summary" },
  { name: "31-copy-only", label: "금액 칸이 없는 상세", eat: { ...BARO, screen: "view" }, ready: "panel-past-summary", control: firms(10) },
  { name: "32-long-firm", label: "긴 상호, 투찰 기록을 못 찾은 사업장", eat: { ...YEOUBI, bidNo: "E261204-702470-0" }, ready: "panel-past-summary" },
  { name: "33-pass-ending", label: "이용권 만료가 가까움", eat: HAEDEUL, ready: "panel-pass-ending", control: ["/__pass?state=active&expiresOn=2026-12-28&endingSoon=1"] },
  { name: "34-pass-ended", label: "이용권 만료", eat: BARO, ready: "panel-past", control: [...firms(10), "/__pass?state=ended&expiresOn=2026-12-01"] },
  { name: "35-loading", label: "불러오는 중", eat: BARO, ready: "panel-loading", control: [...firms(10), "/__hold?on=1"] },
  { name: "36-waiting", label: "명단 나오기 전", eat: notice("E261204-702480-0"), ready: "panel-past" },
  { name: "37-closed-no-bid-record", label: "마감, 넣은 기록 없음", eat: notice("E261204-702481-0"), ready: "panel-past" },
  { name: "38-closed-not-computed", label: "마감, 계산하지 못한 값", eat: notice("E261204-702483-0"), ready: "panel-message" },
  { name: "39-no-past-award", label: "지난 낙찰이 없는 학교", eat: notice("E261204-702475-0"), ready: "panel-past" },
  { name: "40-floor88-no-past", label: "하한율 88%, 지난 낙찰 없음", eat: notice("E261204-702474-0"), ready: "panel-past" },
  { name: "41-result-won-with-ours", label: "개찰 결과, 추천이었다면 낙찰", eat: notice("E261204-702490-0"), ready: "panel-track" },
  { name: "42-result-under", label: "개찰 결과, 추천이었다면 하한미달", eat: notice("E261204-702492-0"), ready: "panel-track" },
  { name: "43-won", label: "낙찰받은 공고", eat: notice("E261204-702493-0"), ready: "panel-track" },
  { name: "44-own-below-floor", label: "내 값이 하한미달", eat: notice("E261204-702494-0"), ready: "panel-track" },
  { name: "45-not-bid", label: "안 넣은 공고의 결과", eat: notice("E261204-702495-0"), ready: "panel-track" },
  { name: "46-no-award", label: "유찰", eat: notice("E261204-702496-0"), ready: "panel-big" },
  { name: "47-cancelled", label: "공고취소", eat: notice("E261204-702497-0"), ready: "panel-big" },
  { name: "48-failed", label: "값을 읽지 못함", eat: notice("E261204-702499-0"), ready: "panel-message" },
  { name: "49-update-required", label: "새 버전 필요", eat: HAEDEUL, ready: "panel-update", control: ["/__minimum?version=99.0.0"] },
  { name: "50-update-not-received", label: "새 버전을 받지 못함", step: "새 버전 받기를 누른다", eat: HAEDEUL, ready: "panel-update", control: ["/__minimum?version=99.0.0"] },
  { name: "53-year-two-digits", label: "한 달 낙찰이 두 자리, 최근 1년 펼침", step: "최근 1년을 누른다", eat: seat("한결유통", 8), ready: "panel-past-summary", control: firms(10) },
  { name: "51-fill-and-copy-failed", label: "넣기와 복사 실패", testOnly: true, eat: BARO, ready: "panel-past-summary", control: firms(10) },
];
