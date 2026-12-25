/**
 * @module 책임: 가짜 eaT와 가짜 Server로 패널의 상태 하나하나를 여는 조건(화면 주소, Server 스위치)을 소유한다. 화면을 찍는 시험
 * (`panel-shots.spec.ts`)과 손으로 눌러 보는 실행기(`open-fake.mjs`)가 같은 목록을 쓴다. 업체와 공고번호는 모두 지어낸 것이다.
 */
const HAEDEUL = { firm: "해들푸드", brno: "900-00-00016", bidNo: "E261204-702470-0" };
const YEOUBI = { firm: "(주)여우비축산", brno: "900-00-00035" };
const notice = (bidNo) => ({ ...HAEDEUL, bidNo });

/**
 * 확정 시안(#1390)의 19개 상태다. `name`의 뒷말이 시안의 상태 이름이고, `step`은 화면을 연 뒤 사람이 할 일이다.
 * `control`은 가짜 Server에 켤 스위치와 되돌릴 스위치다.
 */
export const CONFIRMED_STATES = [
  { name: "01-value", label: "값", eat: HAEDEUL, ready: "panel-past" },
  { name: "02-models", label: "모델 칸 펼침", step: "모델 3개를 누른다", eat: HAEDEUL, ready: "panel-models" },
  { name: "03-filled", label: "금액 칸에 넣음", step: "금액 칸에 넣기를 누른다", eat: HAEDEUL, ready: "panel-past" },
  { name: "04-differs", label: "금액 칸이 다름", step: "넣은 뒤 가짜 eaT의 금액을 고친다", eat: HAEDEUL, ready: "panel-past" },
  { name: "05-norecord", label: "모델 기록 없음", eat: { firm: "(주)사아자차카축산유통", brno: YEOUBI.brno, bidNo: "E261204-702470-0" }, ready: "panel-past" },
  { name: "06-loading", label: "불러오는 중", eat: HAEDEUL, ready: "panel-loading", control: ["/__hold?on=1", "/__hold"] },
  { name: "07-floor88", label: "88% 공고, 지난 낙찰 있음", eat: notice("E261204-702473-0"), ready: "panel-past" },
  { name: "08-floor88none", label: "88% 공고, 지난 낙찰 없음", eat: notice("E261204-702474-0"), ready: "panel-past" },
  { name: "09-nopass", label: "이용권 없음", eat: { ...YEOUBI, bidNo: "E261204-702471-0" }, ready: "panel-message", text: "이용권 없음" },
  { name: "10-signin", label: "eatbid 로그인 전", eat: HAEDEUL, ready: "panel-message", text: "eatbid 로그인이 필요해요", control: ["/logout", "/login"] },
  { name: "11-eatout", label: "eaT 로그인 전", eat: { firm: "none", brno: "none", bidNo: "E261204-702470-0" }, ready: "panel-message", text: "eaT에 로그인해 주세요" },
  { name: "12-elsewhere", label: "eaT 목록 화면", eat: { ...HAEDEUL, screen: "list" }, ready: "panel-message", text: "eaT 공고 상세를 열어 주세요" },
  { name: "13-already", label: "이미 넣은 공고", eat: { ...HAEDEUL, submitted: "3541000", able: "N", reason: "이미 응찰하셨습니다." }, ready: "panel-past" },
  { name: "14-waiting", label: "명단 나오기 전", eat: notice("E261204-702480-0"), ready: "panel-tag" },
  { name: "15-result", label: "개찰 결과, 추천이었다면 낙찰", eat: notice("E261204-702490-0"), ready: "panel-track" },
  { name: "16-missed", label: "개찰 결과, 추천이었다면 낙찰 아님", eat: notice("E261204-702491-0"), ready: "panel-track" },
  { name: "17-under", label: "개찰 결과, 추천이었다면 하한미달", eat: notice("E261204-702492-0"), ready: "panel-track" },
  { name: "18-won", label: "낙찰받은 공고", eat: notice("E261204-702493-0"), ready: "panel-track" },
  { name: "19-failed", label: "값을 읽지 못함", eat: notice("E261204-702499-0"), ready: "panel-message" },
];

/** 시안에 그림이 없는 상태다. 같은 판과 낱말로 그렸는지 따로 본다. */
export const UNDRAWN_STATES = [
  { name: "30-past-open", label: "지난 낙찰 펼침", step: "이 학교 지난 낙찰을 누른다", eat: HAEDEUL, ready: "panel-past" },
  { name: "31-copy-only", label: "금액 칸이 없는 상세", eat: { ...HAEDEUL, screen: "view" }, ready: "panel-past" },
  { name: "32-long-firm", label: "긴 상호", eat: { ...YEOUBI, bidNo: "E261204-702470-0" }, ready: "panel-past" },
  { name: "33-pass-ending", label: "이용권 만료가 가까움", eat: HAEDEUL, ready: "panel-pass-ending", control: ["/__pass?state=active&expiresOn=2026-12-28&endingSoon=1", "/__pass"] },
  { name: "34-pass-ended", label: "이용권 만료", eat: { ...YEOUBI, bidNo: "E261204-702471-0" }, ready: "panel-message", text: "이용권 만료", control: ["/__pass?state=ended&expiresOn=2026-12-01", "/__pass"] },
  { name: "35-not-computed", label: "아직 계산 전", eat: notice("E261204-702471-0"), ready: "panel-past" },
  { name: "36-closed-no-bid-record", label: "마감, 넣은 기록 없음", eat: notice("E261204-702481-0"), ready: "panel-tag" },
  { name: "37-closed-no-value", label: "마감, 값도 기록도 없음", eat: notice("E261204-702482-0"), ready: "panel-message" },
  { name: "47-closed-not-computed", label: "마감, 계산하지 못한 값", eat: notice("E261204-702483-0"), ready: "panel-message", text: "이 공고는 값을 드리지 않아요" },
  { name: "48-no-past-award", label: "지난 낙찰 기록 없음", eat: notice("E261204-702475-0"), ready: "panel-past" },
  { name: "38-own-below-floor", label: "내 값이 하한미달", eat: notice("E261204-702494-0"), ready: "panel-track" },
  { name: "39-not-bid", label: "안 넣은 공고의 결과", eat: notice("E261204-702495-0"), ready: "panel-track" },
  { name: "40-no-award", label: "유찰", eat: notice("E261204-702496-0"), ready: "panel-big" },
  { name: "41-cancelled", label: "공고취소", eat: notice("E261204-702497-0"), ready: "panel-big" },
  { name: "42-unregistered", label: "등록 안 된 사업장", eat: { firm: "외부 업체 A", brno: "123-45-67890" }, ready: "panel-message", text: "등록 안 된 사업장이에요" },
  { name: "43-update-required", label: "새 버전 필요", eat: HAEDEUL, ready: "panel-update", control: ["/__minimum?version=99.0.0", "/__minimum"] },
  { name: "44-update-not-received", label: "새 버전을 받지 못함", step: "새 버전 받기를 누른다", eat: HAEDEUL, ready: "panel-update", control: ["/__minimum?version=99.0.0", "/__minimum"] },
  { name: "45-fill-and-copy-failed", label: "넣기와 복사 실패", testOnly: true, eat: HAEDEUL, ready: "panel-past" },
];
