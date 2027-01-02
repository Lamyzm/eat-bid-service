---
id: PRODUCT-DESIGN-SOURCES
status: active
canonical_for: confirmed-screen-design-sources
last_reviewed: 2027-01-01
review_trigger: owner-confirms-or-retires-a-screen-design
---

# 확정 시안 장부 — 화면마다 무엇을 보고 만드는가

화면(route)마다 사장님이 확정한 와이어와 고해상도 시안 링크를 한 줄씩 둔다. 화면을 만들거나 고치는 세션은 이 장부의 그 화면 줄을
먼저 열고, 화면 PR은 그 줄의 링크를 `기준 시안:`에 적고 구현과 나란히 찍은 `대조 사진:`을 붙인다(게이트:
`tools/agent-workflow/design-review.mjs`, 절차: [`apps/web/AGENTS.md`](../../apps/web/AGENTS.md) "디자인 리뷰").

이 장부를 만든 까닭: 2026-12-17 새 랜딩 PR #1097이 확정 고해상도 L1 대신 와이어 규칙만 보고 만들어져 병합됐고, 승인도 시안과
대조하지 않고 했다. 확정 시안 링크가 문서 수십 곳과 세션 대화에만 흩어져 brief에서 빠졌다(#1102).

## 1. 읽는 법

- **상태**는 다섯 가지다.
  - `확정`: 사장님이 답한 시안. 화면 PR의 `기준 시안:`에 쓸 수 있는 것은 이 상태 줄에 있는 링크뿐이다.
    2026-12-17 사장님 위임("전부 추천대로", 결제·계정·eaT 입력·되돌리기 어려운 운영 쓰기는 예외) 뒤에는 기획 세션의 추천안을
    총괄이 승인한 것도 확정이다. 근거 칸에 `위임`으로 적는다.
  - `후보`: 그렸지만 고르지 않았거나 보류된 시안. 기준으로 쓰지 않는다.
  - `폐기`: 더 나중의 확정 시안이 대신한 시안. 대신하는 것을 함께 적는다. 기준으로 쓰지 않는다.
  - `확인 필요`: 구현에 쓰였거나 쓰일 것 같지만 확정 기록을 찾지 못한 시안. 총괄이 사장님께 확인해 `확정`이나 `폐기`로 바꾼 뒤에야
    기준으로 쓴다.
  - `시안 없음`: 그 화면에 시안이 없다. 이 줄의 화면만 PR에 `기준 시안: 없음 — 까닭`을 쓸 수 있다. 다만 실제 업체 자료가 있어 주소를 적지 않은
    `확정` 줄도 `없음 — 주소를 적지 않은 확정 시안(PDR 번호)`이라고 쓴다. 이때 `대조 사진`에는 `해당 없음`을 쓰지 않는다.
- **와이어**는 칸(무엇을 보여 주나)과 흐름의 기준이고, **고해상도**는 겉모양과 배치의 기준이다. 둘 다 있으면 고해상도를 따른다.
  고해상도에서 배치를 바꾼 곳은 와이어와 나란히 보이고 사장님이 고른다(2026-12-13 사장님, 와이어는 길잡이).
- 겉모양(색·글자·간격·부품)은 모든 화면이 §2의 최종 부품판을 따른다.
- 한 Artifact에 화면이 여럿이면 그 화면의 판·파일·안 이름을 링크 옆에 적는다. 와이어플로우(§2)는 상자 이름(`Work`, `DetailPre` 등)으로 가리킨다.
- 링크가 열리는 것은 사장님 계정뿐이다(Artifact는 비공개). 세션은 `mcp__claude-artifacts__read_artifact`나 `list_files`로 연다.

### 1.1 장부를 쓰는 사람과 때

- **기획 세션**: 사장님이 시안을 확정하면 같은 변경(기획 문서 PR)에서 이 장부의 화면 줄을 쓰거나 고친다. 앞 시안은 지우지 않고 §4로 옮겨
  `폐기`와 대신하는 것을 적는다.
- **총괄**: 구현 brief에 이 장부의 그 화면 줄(링크·판 이름)을 그대로 붙인다. `확인 필요` 줄은 사장님께 확인해 고친다.
- **구현 세션**: 시작할 때 이 장부의 그 화면 줄을 연다. brief의 시안과 장부가 다르거나 장부에 그 화면이 없으면 만들기 전에 멈추고 총괄에게
  묻는다. 장부를 스스로 고쳐 맞추지 않는다.

## 2. 모든 화면에 걸리는 기준

| 이름 | 링크 | 담은 것 | 확정 날짜 | 근거 | 상태 |
|---|---|---|---|---|---|
| 최종 부품판 K1+K2 | https://claude.ai/artifact/Q7SA2xfdaGSgvxAjdikZ2k | 겉모양 전부 — 토스증권 PC 실측 K1에 GitHub K2의 줄 앞 모양·조건 판 남는 건수를 섞은 부품판과 치수표. 값의 원천은 핵심 화면 사본 `core9/kit.css` | 2026-12-13 | 사장님 "해당 디자인 문법을 따르는 게 좋아 보임", 08-theme-kit, PDR-0032, PR #940·#951 | 확정 |
| 전체 화면 와이어플로우 | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg | 모든 화면의 회색 상자와 누르는 흐름(#897). 상자: `Landing`·`Login`·`Signup`·`Welcome`·`PassWaiting`·`NotFound`·`States`·`Modal`·`Main`·`Work`·`Result`·`Flow`·`Region`·`DetailPre`·`DetailPost`·`School`·`Firm`·`FirmSearch`·`ExtTab`·`Progress` | 2026-12-12 | 사장님 "모두 추천대로"(12-12), 12-13 와이어 지위 고침, #897 | 확정 |
| 핵심 화면 아홉 (core9) | https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D | 최종 부품판으로 그린 핵심 고객 화면 아홉의 고해상도. 화면 목록 → 화면마다 맨 위 띠에서 상태를 바꾼다. 파일 `work.html`·`result.html`·`analysis.html`·`region.html`·`notice-pre.html`·`notice-post.html`·`school.html`·`firm.html`·`firm-search.html` | 2026-12-14 | 사장님 "추천대로, 지금 좋아 보인다", 결정 공유 노트 `core9/10-decision.md`, 07 §7.4, #908 | 확정 |
| 다음 묶음 다섯 화면 와이어 | https://claude.ai/artifact/1zGqyCmHQ6ggiLWgk5JPNh | 가입·약관, 내 계정, 알림, 월간 리포트, 이용권 대기 — 화면마다 방향 둘~셋. **파란 테두리 A안만 기준**이고 B·C안은 기각 | 2026-12-18 | 10 §10.2·10.5, 사장님 답 넷과 위임, #1089, PR #1095 | 확정 |
| 차트 조작부 부품판 | https://claude.ai/artifact/GeaJH6W2aFeATtexvUkybV | 분석 그림의 도구 띠·그림 안 범례·분절 단추·크게 보기 문법 | 2026-12-16 | 사장님 "오케이, 가보자", #998, PR #1001·#1007 | 확정 |

## 3. 화면별 기준 시안

`확정 와이어`·`확정 고해상도` 칸이 `—`이면 그 층의 시안이 없다는 뜻이다. 고해상도가 없으면 와이어가 기준이다.

펼침판 시안(PDR-0038)의 원본은 `F:/eatbid-local/design/home-expand-2026-12-23/p2`, 창 크기 도구는 같은 폴더의 `tools/`, 로컬 주소는
`http://127.0.0.1:4872/`다. 주소 옵션 `?pass=0`은 이용권 없음, `?ext=0|1|2`는 확장 `연결 전`·`추가함`·`연결됨`이다. 화면 줄의 `#…`는 펼친 칸의
주소이고, 칸은 하나씩 눌러 펼친 상태까지 대조한다. 버전 `1797982261-4a91`부터 빈 상황(`?day=off` 개찰 없는 날, `late` 수집 늦음, `none` 이번 달 넣은
공고 없음, `zero` 사업장 없음, `open` 기본), 상세 단계(`?step=before|wait|after`), 사업장 10곳(`?firms=10`)이 있다. 10곳 상태의 일곱 곳은 이름과
eatbid 값이 지어낸 견본이라 그 숫자를 근거로 쓰지 않는다. 상태별 사진은 `F:/eatbid-local/design/home-expand-2026-12-23/shots/states/`다.

### 3.1 고객 화면 (Web)

| 화면 | route | 확정 와이어 | 확정 고해상도 | 확정 날짜 | 근거 | 상태 |
|---|---|---|---|---|---|---|
| 랜딩 | `/` | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Landing` | https://claude.ai/artifact/WE84pz6aLG1zdvVZg78i4H — 랜딩 고해상도 L1(화면 가득한 어두운 여는 칸, 스크롤에 붙는 세 단계 무대) | 2026-12-13 게시 · 2026-12-18 재확인 | 사장님 12-13 "ㄱㄱ", 12-18 "저걸로", #1096, PR #1097은 이 시안과 어긋나 고치는 중, PDR-0019 | 확정 |
| 로그인 · 이용 신청 상태 | `/login` · `/login/received` | — | 비공개 시안 2027-01-01 확정본. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(#1632)`이라고 쓴다. 홈과 같은 색의 큰 칸 하나와 좁은 칸 둘에서 개찰 시각 · 낙찰 · 전국 투찰이 차례로 펼쳐진다 | 2027-01-01 | 위임(시안 셋 가운데 총괄이 고름), #1632. 이용 신청 상태는 시안에 없어 같은 칸과 색으로 맞췄다. 로그인 뒤 홈으로 이어지는 움직임은 #1436이다 | 확정 |
| 가입·약관 | `/signup`(아직 없음, G2) | https://claude.ai/artifact/1zGqyCmHQ6ggiLWgk5JPNh 가입·약관 A안(한 장 가입) | — | 2026-12-18 | 10 §10.2, #698. 와이어플로우의 `Signup` 상자는 이 A안이 대신한다 | 확정 |
| 첫 화면 | `/welcome`(아직 없음, W1) | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Welcome` | — | 2026-12-12 | 01 §1.2, #1091 | 확정 |
| 내 계정 · 사업장 탭 · 이용권 대기 | `/account` | https://claude.ai/artifact/1zGqyCmHQ6ggiLWgk5JPNh 내 계정 A안 · 이용권 대기 A안 | — | 2026-12-18 | 10 §10.2·10.5, #317, PR #1101. 요금 탭·가격 줄은 보류. 새 내 계정은 아래 `내 계정 (펼침판)` 줄이 대신한다 — 이 줄은 새 화면 병합 전 운영 화면 고침에만 쓴다 | 확정 |
| 지난 리포트 탭 | `/account/reports`(아직 없음, K3) | https://claude.ai/artifact/1zGqyCmHQ6ggiLWgk5JPNh 내 계정 A안 | — | 2026-12-18 | #1092. 펼침판 내 계정 시안에는 이 탭의 자리가 없다 — #1235 옛 기능 표가 다룬다 | 확정 |
| 연락·알림 탭 | `/account/contact`(아직 없음, K4) | https://claude.ai/artifact/1zGqyCmHQ6ggiLWgk5JPNh 알림 A안 · 내 계정 A안 | — | 2026-12-18 | #1093. 펼침판 내 계정은 `로그인과 연락처` 칸이 연락받을 번호를 잇고, 알림 설정의 자리는 #1235 옛 기능 표가 다룬다 | 확정 |
| 결과 머리 알림 줄 · 만료 칩 | `/results` 머리, 위 머리 계정 자리(K5) | https://claude.ai/artifact/1zGqyCmHQ6ggiLWgk5JPNh 알림 A안 | — | 2026-12-18 | #1094. 펼침판 시안에는 이 줄의 자리가 없다 — #1235 옛 기능 표가 다룬다 | 확정 |
| 넣을 공고 | `/work` | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Work` | https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `work.html` | 2026-12-14 | #921, PR #960, PDR-0032·0030. 새 넣을 공고는 아래 `넣을 공고 (펼침판)` 줄이 대신한다 — 이 줄은 새 화면 병합 전 운영 화면 고침에만 쓴다 | 확정 |
| 값 모델 이번 달 선정 표시 | `/work` 값 칸, `/auctions/[auctionId]` 값 판 | — | https://claude.ai/artifact/7bV9X2t47uKbZMzYjzL33j 방향 A | 2026-12-16 | 사장님 "추천대로", #1004, PR #1056. 펼침판의 넣을 공고 `eatbid 추천` 칸이 표에 보일 값을 고르게 하는 것은 값 모델 장부 결정 4와 부딪혀 사장님 확인 전이다(PDR-0038 `관계`) | 확정 |
| 결과 | `/results`, `/results/others` | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Result` | https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `result.html` | 2026-12-14 | #925, PR #991, PDR-0032. core9에 없는 상태(들어옴·멈춤 등)는 R3를 참고한다(§4, 총괄 12-18). 명단을 기다리는 줄·칩 글은 core9 `명단 대기` 대신 `명단 나오기 전`(12-19 사장님, #1136). 새 결과는 아래 `결과 (펼침판)` 줄이 대신한다 — 이 줄은 #1180 병합 전 운영 화면 고침에만 쓴다 | 확정 |
| 결과 머리 개표판 | `/results` 내 공고 머리 | — | https://claude.ai/artifact/8PJbtFnzNXT73j3tj6K6wt — 눈에 띄는 특징 세 방향 가운데 **A · 아침 개표판만 기준**(B 내 지역 판도·C 어제 되감기는 기각) | 2026-12-19 | 사장님 12-19 A안 선택(총괄 전달), PDR-0032 결정 15, #1143. 판 밖 조건 줄·목록은 core9 `result.html`을 따른다. PDR-0035가 PDR-0032 결정 15를 대신해 새 결과에는 이 판이 없다 — 지금 운영 화면 고침에만 쓴다 | 확정 |
| 지역 상세 | `/analysis/areas/[eligibilityAreaId]` | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Region` | https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `region.html` | 2026-12-14 | #930, PR #1080 | 확정 |
| 공고 상세 (개찰 전·뒤·명단 대기) | `/auctions/[auctionId]` | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `DetailPre` · `DetailPost` | https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `notice-pre.html` · `notice-post.html` | 2026-12-14 · 문장 2026-12-19 | #932, PR #962. 문장 다섯(그림 위 넘침 안내·같은 날 공고 품목과 사실 줄·첫 판 제목·`명단 나오기 전`)은 core9 글 대신 사장님이 12-19 고른 추천안을 따른다(#1136). 새 상세는 아래 `공고 상세 (펼침판)` 줄(PDR-0038)이 대신한다 — 이 줄은 #1181 병합 전 운영 화면 고침에만 쓴다 | 확정 |
| 학교 상세 | `/organizations/[organizationId]` | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `School` | https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `school.html` | 2026-12-14 · 문장 2026-12-19 | #934, PR #985. 그림 위 넘침 안내 문장은 공고 상세와 같은 12-19 추천안을 따른다(#1136) | 확정 |
| 분석 그림 보기 탭 · 전국 배경 점 · 품목별 달 선 | 학교 상세·심화 분석의 그림 칸 | — | https://claude.ai/artifact/1KrwDUR44PjH5DVm1woXA1 — 새 차트 후보 시안(누적 곡선, 내 값↔낙찰 값, 전국 배경, 축 고정) | 2026-12-16 | 사장님 "모든 아이디어 다 채용, 탭이나 옵션으로", #998·#1044, PR #999·#1048 | 확정 |
| 업체 찾기 | `/firms` | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `FirmSearch` | https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `firm-search.html` | 2026-12-14 | #938·#1005, PR #1078. 새 업체 찾기는 아래 `업체 찾기 (펼침판)` 줄이 대신한다 — 이 줄은 새 화면 병합 전 운영 화면 고침에만 쓴다 | 확정 |
| 업체 상세 | `/firms/[supplierPartyId]` | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Firm` | https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `firm.html` | 2026-12-14 | #938·#1005, PR #1078. 새 업체 상세는 아래 `업체 상세 (펼침판)` 줄이 대신한다 — 이 줄은 새 화면 병합 전 운영 화면 고침에만 쓴다 | 확정 |
| 앱 껍데기 — 위 머리 · 메뉴 · 화면 안 탭 · 찾기 칸 | 모든 `(workspace)` 화면 | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Main` | https://claude.ai/artifact/FxZMgXGfJTuKrgE6hFKjTU — 메뉴 안 1+2 고해상도(위 메뉴·화면 안 탭·찾기 칸). 위 머리 겉모양은 https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D 의 `header.top` | 2026-12-16 | 사장님 "추천대로 안 1+2로 해"(비교 캔버스에서 고름), 위임, #997·#1019, PR #946·#1018·#1024. 위 머리·메뉴의 겉모양과 메뉴 셋은 펼침판 시안(아래 `펼침판 앱 껍데기` 줄)이 대신한다(2026-12-23). 화면 안 탭 문법은 이 줄이 남는다. 찾기 칸 아래 판(#997 안 2)은 2026-12-24 PDR-0041이 대체했다(아래 `머리 찾기` 줄) | 확정 |
| 펼침판 앱 껍데기 — 위 머리 · 메뉴 셋 · 머리 찾기 · 사업장 고르기 · 계정 단추 · 펼침판 · 칸 색 | 모든 `(workspace)` 화면(메뉴 셋은 #1185 전환 뒤) | — | https://claude.ai/artifact/5Jq8PAAqapTXK5zUGnjsT2 버전 `1797985408-a36c` — 일곱 파일이 함께 쓰는 머리(`shell.css`·`shell.js`·`search.js`)와 판·칸·펼침·창 크기 규칙(`core.js`·`app.css`·`more.css`·`fit.css`) | 2026-12-23 | 사장님 2026-12-23 펼침판 "구현 시작"(조정 세션 전달), PDR-0038 결정 1·2·5·8, 에픽 #1169, 부품 #1236 | 확정 |
| 머리 찾기 — 판·최근 찾은 것·종류 탭·결과 없음 | 모든 `(workspace)` 화면 | — | 비공개 시안 2026-12-24 `머리 찾기` 2안. 주소를 적지 않으며 화면을 고치는 세션은 조정 세션에게 받는다 | 2026-12-24 | 시안 셋 가운데 2안(조정 세션 전달), PDR-0041, #1326. 머리 칸의 자리와 크기는 위 `앱 껍데기` 줄 그대로다 | 확정 |
| 홈 — 첫 화면 시안에 없는 칸과 상황 | `/home`(로그인 뒤 첫 화면·위 메뉴 첫 자리 #1403, #1179·#1182) | — | https://claude.ai/artifact/RSaPHxKm4voPe9pF6PvA8D 버전 `1798036506-13c1`(`홈 덜어내기` 1안) — 머리와 펼친 칸 `#results`·`#map`·`#what`. 그 밖의 칸과 상황은 https://claude.ai/artifact/5Jq8PAAqapTXK5zUGnjsT2 버전 `1797985408-a36c` `index.html` — 칸 `#clock`·`#results`·`#what`·`#rank`. `전국 현황판` 칸은 비공개 시안 2026-12-24 확정본이고 위 두 시안의 `#map`·`#notices`를 대신한다. 실제 학교·업체 자료가 있어 주소를 적지 않으며, 접힌 모습과 휴대폰은 그 시안에 없어 PDR-0039의 표가 정한다 | 2026-12-24 | 사장님 2026-12-23 펼침판 "구현 시작", 2026-12-24 `홈 덜어내기` 1안과 전국 현황판 "이대로 넣어"(조정 세션 전달), PDR-0038 결정 1·6·7·8, PDR-0039, #1179·#1182. 구현이 시안과 다른 자리는 PR #1285의 `시안과 다른 점` 표에 있다. 홈을 먼저 완성해 사장님이 눌러 본 뒤 다른 화면을 시작한다. 2026-12-31부터 첫 화면과 거기서 바뀐 펼친 칸은 아래 `홈 첫 화면` 줄(지금은 PDR-0048)이 앞서고, 이 줄은 그 시안에 없는 것(펼친 `전국 현황판`, 확장 미연결, 수집 늦음, 읽지 못함)에만 쓴다 | 확정 |
| 홈 첫 화면 | `/home`(#1592) | — | 비공개 시안 2027-01-01 확정본 홈 다 안. 주소를 적지 않는다. 화면을 만드는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0048)`이라고 쓴다. 이용권 없음, 사업장 없음, 넣은 공고 없음, 오늘 마감 없음, 오후와 모두 끝난 뒤는 시안에 없어 앞 홈의 말과 단추를 같은 배치에 옮긴다. 펼친 칸의 내용은 시안이 아니라 앞 홈의 것을 잇는다 | 2027-01-01 | 사장님 2027-01-01 확정(총괄 전달), PDR-0048, #1592. 마감과 개찰의 시각은 PDR-0046 결정 1을 따른다 | 확정 |
| 결과 | `/results`(#1180) | — | https://claude.ai/artifact/5Jq8PAAqapTXK5zUGnjsT2 버전 `1797985408-a36c` `results.html` — 칸 `#wins`·`#trend`·`#near`·`#model`·`#taker`·`#mylist` | 2026-12-23 | 사장님 2026-12-23 펼침판 "구현 시작"(조정 세션 전달), PDR-0038 결정 1, #1180 | 확정 |
| 공고 상세 — 첫 화면 시안에 없는 칸과 상황 | `/auctions/[auctionId]`(#1181) | — | https://claude.ai/artifact/5Jq8PAAqapTXK5zUGnjsT2 버전 `1797985408-a36c` `detail.html` — 칸 `#roster`·`#past`·`#region`·`#rec`·`#firms` | 2026-12-23 | 사장님 2026-12-23 펼침판 "구현 시작"(조정 세션 전달), PDR-0038 결정 1, #1181. 개찰 전·명단 나오기 전은 `?step=before|wait`. 2026-12-31부터 첫 화면과 거기서 바뀐 펼친 칸은 아래 `공고 상세 첫 화면` 줄(PDR-0046)이 앞서고, 이 줄은 그 시안에 없는 것에만 쓴다 | 확정 |
| 공고 상세 첫 화면 | `/auctions/[auctionId]`(#1547) | — | 비공개 시안 2026-12-31 확정본 공고 상세 A안. 주소를 적지 않는다. 화면을 만드는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0046)`이라고 쓴다 | 2026-12-31 | 사장님 2026-12-31 확정(총괄 전달), PDR-0046, #1526. 마감과 개찰의 시각은 시안이 아니라 PDR-0046 결정 3을 따른다. 다시 보기(#1294)가 병합된 뒤 시작한다 | 확정 |
| 넣을 공고 | `/work` | — | https://claude.ai/artifact/5Jq8PAAqapTXK5zUGnjsT2 버전 `1797985408-a36c` `notices.html` — 칸 `#list`(처음부터 펼침)·`#due`·`#area`·`#food`·`#value` | 2026-12-23 | 사장님 2026-12-23 펼침판 "구현 시작"(조정 세션 전달), PDR-0038 결정 1·4, PDR-0037 결정 2·3. 2026-12-31부터 아래 `넣을 공고` 확정본(PDR-0053) 줄이 앞서고, 이 줄은 그 시안에 없는 것에만 쓴다 | 확정 |
| 넣을 공고 — 마감 시각으로 묶은 목록과 사업장마다의 값 | `/work`(#1557) | — | 비공개 시안 2026-12-31 확정본 넣을 공고 `합친 안`. 주소를 적지 않는다. 화면을 만드는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0053)`이라고 쓴다 | 2026-12-31 | 사장님 2026-12-31 확정(총괄 전달), PDR-0053, #1526. 첫 화면을 먼저 내고 `사업장별 eatbid 추천`과 나머지 칸을 이어서 낸다 | 확정 |
| 업체 찾기 | `/firms` | — | https://claude.ai/artifact/5Jq8PAAqapTXK5zUGnjsT2 버전 `1797985408-a36c` `firms.html` — 칸 `#list`·`#area`·`#food`·`#last` | 2026-12-23 | 사장님 2026-12-23 펼침판 "구현 시작"(조정 세션 전달), PDR-0038 결정 1·3·4 | 확정 |
| 업체 상세 | `/firms/[supplierPartyId]` | — | https://claude.ai/artifact/5Jq8PAAqapTXK5zUGnjsT2 버전 `1797985408-a36c` `firm.html?id=` — 칸 `#score`·`#bids`·`#area`·`#meet`·`#taker`·`#list`. 내 사업장과 다른 업체(`id=1976`)를 함께 본다 | 2026-12-23 | 사장님 2026-12-23 펼침판 "구현 시작"(조정 세션 전달), PDR-0038 결정 1·3·4 | 확정 |
| 내 계정 | `/account`(#1250) | — | https://claude.ai/artifact/5Jq8PAAqapTXK5zUGnjsT2 버전 `1797985408-a36c` `account.html` — 칸 `#biz`·`#ext`·`#pass`·`#me`·`#help`. 확장 사진 안내는 `guide.js`·`guide/`(#1202). 사업장 표의 지역 열과 이용권 기간 막대, `평균이면` 열은 넣지 않았다. 까닭은 #1250 PR의 `시안과 다른 점` 표에 있다 | 2026-12-23 | 사장님 2026-12-23 펼침판 "구현 시작"(조정 세션 전달), PDR-0038 결정 1·4·6, #1202 | 확정 |
| 전국 개찰 · 다시 보기 | `/openings` | — | 비공개 시안 2026-12-24 확정본. 실제 업체·학교 자료가 있어 주소를 적지 않는다. 구현 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0040)`이라고 쓴다 | 2026-12-24 | PDR-0040, #1292 | 확정 |
| 상태판 · 404 · 공통 대화창 | 모든 화면의 칸 경계·전체 화면 상태·`not-found`·대화창 | https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `States` · `NotFound` · `Modal` | — | 2026-12-13 | 01 §1.3·1.4, `Modal`은 사장님 12-13 확인, #915·#916, PR #942·#944 | 확정 |
| 성적 — 다시 계산한 성적의 모델별 줄 · 기간 고르기 | `/review` | — | https://claude.ai/artifact/N7Tfu7XK9X4LfvNACyGeXy A안 | 2026-12-16 | 사장님 "추천대로 해", #1041·#1049, PR #1043·#1059·#1070 | 확정 |
| 성적 — 말 옆 물음표 풀이(아래 도움말 접기 대신) | `/review` | — | https://claude.ai/artifact/6NYEYG3qTeNebUKS77Teor A안 | 2026-12-17 | 위임(추천 A), #981, PR #993 | 확정 |
| 성적 — 월간 리포트(사업장 10곳 이상 꼴) | `/review` 맨 위(R) | https://claude.ai/artifact/1zGqyCmHQ6ggiLWgk5JPNh 월간 리포트 A안 | https://claude.ai/artifact/LGgeQhSfcXLVKSwoGTbGfs `A · 사업장 요약 표 먼저` 칸(B·C는 기각) | 2026-12-18 · 고해상도 2026-12-19 | PDR-0018, 10 §10.2, #744, 사장님 12-19 A안 고름, #1147 | 확정 |
| 도움말 — 첫 화면, 글 한 장, 확장 설치, 문제 해결 | `/help`, `/help/<글 이름>`, `/help/trouble` | — | 비공개 시안 2027-01. 주소를 적지 않는다. 화면을 만드는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0054)`이라고 쓴다 | 2027-01-02 | 사장님 2027-01-02 확정(총괄 전달), PDR-0054, #1713. `화면 보는 법`과 남은 글은 두 번째 PR에서 같은 꼴로 만든다 | 확정 |
| 도움말 · 확장 설치 | `/help`, `/help#install`, `/extension` | — | 비공개 시안 2027-01-01 확정본. 주소를 적지 않는다. 화면을 만드는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0051)`이라고 쓴다 | 2027-01-01 | 사장님이 세 방향에서 `한 장씩 넘기기`를 고름, 다듬은 화면은 병합 전 확인, PDR-0051, #1596 | 폐기 — 위 줄의 시안이 대신한다 |
| 사용 설명서 | `/guide` | — | 비공개 시안 2027-01-01 확정본. 주소를 적지 않는다. 화면을 만드는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0052)`이라고 쓴다 | 2027-01-01 | 위임(추천 `한 장에서 이어 보기`), 1~6번은 움직이는 그림, PDR-0052, #1633 | 폐기 — `도움말` 줄의 2027-01-02 시안이 대신한다. 8~13번은 #1713의 두 번째 PR까지 이 꼴로 남는다 |
| 도움말 | `/help` | — | https://claude.ai/artifact/CkCNL9XkeHLc1X5Da1m3PK B안 '패널에 뜬 표지로 찾기' | 2026-12-19 | 사장님이 세 방향(A 목차·B 표지·C 순서)에서 B안을 고름, PDR-0017 결정 7, #1145 | 폐기 — 위 줄의 시안이 대신한다 |
| 약관 · 개인정보 처리방침 | `/terms`, `/privacy`, `/privacy/<시행일>` | — | — | — | 글 화면. 문구 권위는 `docs/product/legal/` | 시안 없음 |
| 로그인 뒤 계정 갈림 · 옛 주소 redirect | `/setup`·`/today`·`/floor` → 새 주소 | — | — | — | 화면이 없는 주소 이동 | 시안 없음 |

### 3.2 확장

| 화면 | 자리 | 확정 와이어 | 확정 고해상도 | 확정 날짜 | 근거 | 상태 |
|---|---|---|---|---|---|---|
| 확장 사이드 패널 | `apps/extension/src/panel`, `entrypoints/sidepanel` | — | 비공개 시안 2026-12-31 확정본 `합친 안`. 저장소가 공개라 주소를 적지 않는다. 구현 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0047)`이라고 쓴다 | 2026-12-31 | 사장님 2026-12-31 확정(총괄 세션 전달), PDR-0047, #1556 | 확정 |
| 확장 사이드 패널 — 위 확정본에 없는 상태와 끝난 공고의 `개찰 결과` | 같은 자리 | — | 비공개 시안 2026-12-25 확정본 D안. 저장소가 공개라 주소를 적지 않는다(총괄 2026-12-25). 구현 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0023)`이라고 쓴다 | 2026-12-25 | 사장님 2026-12-25 확정(총괄 세션 전달), PDR-0023 "2026-12-25에 고친 것", #1390 | 확정 |
| 확장 연습 화면 | `entrypoints/practice` | — | — | — | 시안 기록 없음 | 시안 없음 |

### 3.3 운영 화면

| 화면 | route | 확정 와이어 | 확정 고해상도 | 확정 날짜 | 근거 | 상태 |
|---|---|---|---|---|---|---|
| 고객 목록 · 고객 한 명 · 계정 켜기 | `/admin/customers`, `/admin/customers/[workspaceId]` | — | 비공개 시안 2026-12-25 `계정 단위 고객 화면` 확정본. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0044)`이라고 적는다 | 2026-12-25 | 사장님 2026-12-25 확정(총괄 세션 전달), PDR-0044, #1445 | 확정 |
| 자리 · 고객 한 명의 `맡은 지역` | `/admin/seats`, `/admin/customers/[workspaceId]` | 비공개 시안 2027-01-01 `자리` 구조 시안. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(PDR-0049)`이라고 적는다 | — (색과 크기는 위 고객 목록과 같다) | 2027-01-01 | 사장님 2027-01-01 구조 확인(총괄 세션 전달), PDR-0049, #1600 | 확정 |
| 업체 찾기 | `/admin/firms/find` | — | 비공개 시안 2027-01 `업체 찾기` 가안. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(비공개 시안 2027-01)`이라고 적는다 | 2027-01-01 | 사장님 2027-01-01 확정(총괄 세션 전달), #1676 | 확정 |
| 전화할 곳 | `/admin/firms` | — | 비공개 시안 2027-01 `전화할 곳`. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(비공개 시안 2027-01)`이라고 적는다 | 2027-01-01 | 사장님 2027-01-01 확정(총괄 세션 전달), #1689. 번호 칸은 2027-01-02 #1685에서 시안 밖으로 더함 | 확정 |
| 업체 한 곳 | `/admin/firms/[supplierPartyId]` | — | 비공개 시안 2027-01 `업체 한 곳`. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(비공개 시안 2027-01)`이라고 적는다 | 2027-01-01 | 사장님 2027-01-01 확정(총괄 세션 전달), #1689. 번호 칸은 2027-01-02 #1685에서 시안 밖으로 더함 | 확정 |
| 통화 | `/admin/firms/[supplierPartyId]/calls/[callId]` | — | 비공개 시안 2027-01 `통화`. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(비공개 시안 2027-01)`이라고 적는다 | 2027-01-01 | 사장님 2027-01-01 확정(총괄 세션 전달), #1693. 번호 칸은 2027-01-02 #1685에서 시안 밖으로 더함 | 확정 |
| 통화 대본 고치기·인쇄 | `/admin/firms/script` | — | 비공개 시안 2027-01 `통화 대본`과 A4 두 쪽. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안(비공개 시안 2027-01)`이라고 적는다 | 2027-01-01 | 사장님 2027-01-01 확정(총괄 세션 전달), #1693 | 확정 |
| 운영 영역 — 연결 계정·중복 투찰·설정 | `/admin/settings` | — | https://claude.ai/artifact/Q7JefwxcAu4jnuCcyotGWN 운영 영역 시안 3판(장 열셋, ⑩ 고객 쪽 확장·⑫ 상태 그림 포함) | — | `admin-area.md`(초안), 사장님 결정 Q18~ 반영 3판(12-08). 고객 화면은 위 줄이 대신한다. 문서가 초안이라 확정 기록이 불분명 | 확인 필요 |
| 운영 첫 화면 · 할 일 | `/admin` | — | https://claude.ai/artifact/KpRf3NVYPQYTLdi6mqaMNQ `A · 할 일 먼저` 판(세 방향 고르기 판의 첫 칸) | 2026-12-19 | 사장님이 세 방향(A 할 일 먼저·B 고객 표 먼저·C 자리 지도 먼저) 가운데 A를 고름. PDR-0015 Active 결정 1, #1144 | 확정 |
| 어드민 메뉴 지도 · 업체 · 연락 기록 | `/admin/firms/**` | — | https://claude.ai/artifact/WkJbWPjhtBr8eknPsKTFAE 어드민 정보 구조 시안(PC) | — | `admin-ia/README.md`(초안), PDR-0015. 할 일 첫 화면은 위 줄(A안)이, 업체 화면 셋은 위의 `업체 찾기`·`전화할 곳`·`업체 한 곳` 줄이 대신한다 | 확인 필요 |
| 운영 자리 지도 · 업체로 찾기 | 운영 `자리`(아직 없음) | — | https://claude.ai/artifact/FsJEXcmgkJmiRqyLMK5Fp2 A. 운영 `자리` · B. 고객 이용권 자리 | — | `seat-map.md`, PDR-0029(닫음, PDR-0050이 대체) | 확인 필요 |
| 요금·청구 | `/account/billing`(K2, 보류) | — | https://claude.ai/artifact/EopvM4sLwuxjpUho388jre 판 A 내 계정 → 요금 · B 청구서 상세 · C 이용권 없음·만료 | — | 요금 방식 미정으로 보류(10 §10.5 1번), PDR-0016 Proposed | 후보 |
| 수집 관제 | `/admin/collection/**` | — | — | — | 시안 기록 없음 | 시안 없음 |
| 값 배정 | `/admin/value-orders` | — | 비공개 시안 2026-12-25 `값 배정` 확정본. 주소를 적지 않는다. 화면을 고치는 세션은 총괄에게 받고, 화면 PR에는 `기준 시안: 없음 — 주소를 적지 않은 확정 시안`이라고 적는다 | 2026-12-25 | #1395 | 확정 |

## 4. 후보 · 폐기 · 확인 필요 · 참고 시안 (기준으로 쓰지 않음)

| 링크 | 담은 것 | 대신하는 것 / 까닭 | 상태 |
|---|---|---|---|
| 비공개 시안 2026-12-31 확정본 홈 A안(주소를 적지 않음) | 홈 첫 화면 — 맨 위 가로 시각 줄과 공고 표가 있는 비교 칸(#1546, PR #1580) | 비공개 시안 2027-01-01 확정본 홈 다 안(§3.1 `홈 첫 화면`, PDR-0048). 접힌 칸의 표가 그림 자리를 줄였다 | 폐기 |
| https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Flow`, https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `analysis.html` | 심화 분석 내 지역·전국 화면(`/analysis`, `/analysis/national`, #928, PR #989) | 화면을 지웠다(#1509). 지역 하나는 `지역 상세` 줄이, 전국은 홈의 전국 현황판 칸이 대신한다. 두 링크의 다른 화면 판은 위 줄의 상태 그대로다 | 폐기 |
| https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg `Flow`, https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `analysis.html` | 심화 분석 오늘 수집 탭(`/analysis/today`, #929, PR #1075) | 화면을 지웠다(#1509). 홈의 전국 현황판 칸이 대신한다 | 폐기 |
| https://claude.ai/artifact/BoqhJbg5gD5sX51WmKhJbG | 재설계 시안 — 홈·결과 `1797772702-640a`(`index.html`·`results.html`), 공고 상세 최종 `1797778559-692d`(`detail.html`), 세 화면의 `header.top`과 공통 마감 패스. 인계 요약은 공유 노트 `home-handoff-summary.md` | 펼침판 시안 `1797985408-a36c`(§3.1, PDR-0038, 2026-12-23). PDR-0035·0036 가운데 대체되지 않은 결정은 그대로다 | 폐기 |
| https://claude.ai/artifact/KaZQiXFxPWFJZ4c5S8XmAN 버전 `1798182615-2e3b` | 로그인 — 로고가 화면이 되고 네모 창에서 세 장면이 이어진다(2026-12-25 확정, #1402·#1428) | 로그인 확정본 2027-01-01(§3.1, #1632). 세 장면과 그 순서는 그대로 잇는다 | 폐기 |
| https://claude.ai/artifact/QjuAQMvkutxsLhrUx4ZkzX | 랜딩 L1 시안 셋(A·B·C, 12-17). PR #1097이 이 A안으로 지어졌다 | 확정 고해상도 L1(§3.1 랜딩)을 보지 않고 새로 지은 것. 사장님 12-17 "저거 아닌 거 아니야?" | 폐기 |
| https://claude.ai/artifact/DWXmZugScuysGhGK7b8biM | 랜딩 11차 캔버스(PC·휴대폰, 가입 길 다섯, 12-09) | 랜딩 L1, 가입은 다음 묶음 와이어 A안 | 폐기 |
| https://claude.ai/artifact/JPbzmdZL5ySiBBw7Zb9ypc | #560 처음 쓰는 길 — 가입부터 eaT 첫 값·문의까지 | 다음 묶음 와이어 가입·내 계정 A안 | 폐기 |
| https://claude.ai/artifact/MZsr4r2HYp94aadw7ed8Gu | #1065 등록 뒤 다음 할 일 — 준비 순서 시안(총괄 승인 12-17) | 다음 묶음 와이어 내 계정 A안(PR #1101이 `/setup`을 걷음) | 폐기 |
| https://claude.ai/artifact/3k2rEJoGtXP6Pujf24k1eL | 고해상도 확정 화면 T1 모음(공고·학교·업체·업체 찾기·전국, 12-13) | 핵심 화면 아홉 core9(12-14) | 폐기 |
| https://claude.ai/artifact/Qc8vy44t5s4UMU5Xs5XSxs https://claude.ai/artifact/8Wid9C2pq2LUZQREeYK4ne https://claude.ai/artifact/RV3Fqk1igUKEPzsPgpyDEe https://claude.ai/artifact/4taXaA8g7ntNokZYjWHrtK | 12-12 고른 A안 고해상도: 공고 상세 N2, 학교 상세 S2, 업체 상세 F1, 업체 찾기 FS1 | T1(12-13) → core9(12-14) | 폐기 |
| https://claude.ai/artifact/LCnuL8bVd7u6JrkkHYbpRR https://claude.ai/artifact/9Pnsj59jRPujYbMLCFJjJ6 https://claude.ai/artifact/GC9Y472Q8iBqNxrNhZufP3 | 넣을 공고 W1·W2 비교, 결과 R2, 공고 상세 T1·T2 비교 | core9 | 폐기 |
| https://claude.ai/artifact/AwnLTmkmtQEjJhGxS41xA5 https://claude.ai/artifact/LeWLNUusR962CBVKpMNRvF https://claude.ai/artifact/Wc722UDbNdHPaks9pgbLt2 | 심화 분석 A·B·C(전국 A안 확정본), 내 지역 먼저 A·B, 오늘 수집 L1·L2 | core9 `analysis.html`·부품판 `l3.html` | 폐기 |
| https://claude.ai/artifact/8DVPRLpFzh2eD9G9qm2vhJ https://claude.ai/artifact/Gym4VHpkXvaLVMNsVYeRcD | 지도 고해상도 M1·M2, 지도 중심 화면 시안 | 지도 화면을 따로 두지 않음(PDR-0032) | 폐기 |
| https://claude.ai/artifact/A1ip7YhPKZFTanU5ZJVnJV | 부품판 세 갈래 비교 | 최종 부품판 K1+K2 | 폐기 |
| https://claude.ai/artifact/6FPUSaFyWFhTQ842tryAq2 | 메뉴 방식 비교 캔버스 | 고른 안 1+2의 고해상도(§3.1 앱 껍데기) | 폐기 |
| https://claude.ai/artifact/Q34q5SmBisrk8dMgn7EiXa https://claude.ai/artifact/XoRD3aQBZaCpaLXseMPq3h https://claude.ai/artifact/FnXwcDgHCPnfxcegzsFZJV | 업체 조회(#554), 탐색 흐름(#652), 여러 사업장 값 참고 시안 | core9 업체·공고·넣을 공고, 앱 껍데기 찾기 칸 | 폐기 |
| https://claude.ai/artifact/QE3Kidfkxx4symgpQ8fRF5 | #563 분석 차트 묶음 시안 | core9 그림 + 새 차트 후보 + 차트 조작부 부품판 | 폐기 |
| https://claude.ai/artifact/SQZyghAniqYuo14UU4N4we | 확장 사이드 패널 와이어 3안과 고른 B안 고해상도(#982, 12-15) | 확장 사이드 패널 D안(§3.2, 12-25) | 폐기 |
| https://claude.ai/artifact/FxgjJFsRTJVYvBdY788YVb | 확장 다음 버전 패널 시안 v11(#565) | 확장 사이드 패널 B안 고해상도, 지금은 D안(§3.2) | 폐기 |
| https://claude.ai/artifact/VGYmLB77Dhh5kZDiV79xsZ https://claude.ai/artifact/GjKoFtWtMSinDuj35BHkQM https://claude.ai/artifact/4r9pKoofxkfbnkcMJfYZHM https://claude.ai/artifact/PNJrjxGzuJHyo2bk999PdF https://claude.ai/artifact/Ba3qsofyeeRC4fRjt8CuUb https://claude.ai/artifact/QPcLPtXdeLzGBBnejUNmwG https://claude.ai/artifact/CtC8AY8FJbjLdMkBksfxiL https://claude.ai/artifact/KcbVpeC8px1p7YYyvBZHcC https://claude.ai/artifact/52kJxgvDCffuwziFvURo2g https://claude.ai/artifact/NLQ44czt4d9LJV8SWYSR6q https://claude.ai/artifact/2dJorRh2PnoC4jw2TV1mRo | 12-06~12-09 화면 시안(결과·성적·넣을 공고·심화 분석·공고 상세·학교·이용권·내 계정, #444 성적 비교 v2) | 와이어플로우(12-12) → core9(12-14), 다음 묶음 와이어 | 폐기 |
| https://claude.ai/artifact/ChwyjQDv1CuyDCNL9c3U29 https://claude.ai/artifact/C4fvHwRcHMYw5jh7ZRMG9e https://claude.ai/artifact/ShgtgFMBors6s6evqSQ5KE https://claude.ai/artifact/RLSsC3eTfFuyEpiF4capoU https://claude.ai/artifact/ExeMVwSEVoV8Xe7kWtNDuL https://claude.ai/artifact/AwECPt1xpj5PynBMhKGU8d https://claude.ai/artifact/N2XBjhcf7NCqeAHjXtSmvw | 12-11~12-12 심화 분석 작업대(PR #842 닫음)·화면 아홉 첫 묶음·공고 상세 동면유치원·결과·넣을 공고·심화 분석 세 장·두 안 비교 | 와이어플로우 → core9 | 폐기 |
| https://claude.ai/artifact/EZdfKvKNr4ZpnwS6DrXzCg | 결과·넣을 공고 — 고른 판 R2·W2와 새 판 R3·W3 비교(`result-hd/r3`·`work-hd/w3`: 두 탭·즉시 반영·멈춤·수집 늦음) | 기준은 뒤 판인 core9 `result.html`·`work.html`(12-14 사장님 확인). core9에 없는 상태(들어옴·멈춤 등)를 그릴 때만 참고한다(총괄 12-18) | 참고 |
| https://claude.ai/artifact/AQjUKqTP29v92Poe9QydNQ | 값 계산 방법 고르기 시안(#609) | 표시는 값 모델 선정 표시(§3.1)가 맡음. 고르기 화면은 아직 기획 대상이 아님 | 후보 |
| https://claude.ai/artifact/3FHRUaj5HQLXeQj3JmiQ2e | 공고 상세 지도 시안 A·B·C(12-17) | 사장님 "이거 말고, 예전의 실시간 공고·지도 뷰"라고 답한 뒤 새 버전이 올라옴. 고른 안 기록이 없다 | 확인 필요 |
| https://claude.ai/artifact/X2MVTDq5KJxqyJChKhb9o7 | #561 월간 성적 리포트 시안(PDR-0018 명세의 시안) | 결정(PDR-0018)은 Active지만 이 시안 자체의 확정 기록과, 다음 묶음 와이어 A안과의 관계가 불분명 | 확인 필요 |
| https://claude.ai/artifact/X5icvVUcXX6med6NA4Aqmd | 눈에 띄는 기능 회색 시안(#975). `v.html#a3` 오늘 개찰 띠가 결과 PR #991에 들어감 | 고해상도 세 방향(§3.1 결과 머리 개표판, 12-19 A안)이 대신한다. 띠는 #1103에서 걷힘 | 폐기 |

## 5. 확인 필요 목록

총괄이 그 화면을 만들게 될 때 사장님께 여쭙고, 답을 받으면 이 장부의 상태 칸을 고친다. 고치기 전에는 이 링크를 `기준 시안:`에 쓸 수 없다.

1. 공고 상세 지도 시안(§4 `3FHRUa…`) — 어느 안으로 가는가, 아니면 폐기인가.
2. #561 월간 리포트 시안(§4 `X2MVTD…`) — 리포트 화면의 고해상도 기준으로 쓰는가, 다음 묶음 와이어 A안만 기준인가.
3. ~~눈에 띄는 기능 회색 시안(§4 `X5icvV…`)~~ — 12-19 답: 고해상도 세 방향의 A안 아침 개표판(§3.1). 회색 시안은 폐기.
4. ~~공개 도움말 `/help`(§3.1)~~ — 2026-12-19 B안으로 확정(§3.1).
5. 운영 화면 셋(§3.3: 운영 영역 3판, 어드민 정보 구조, 자리 지도) — 확정 시안으로 볼 것인가. 할 일 첫 화면은 2026-12-19 A안으로 확정했다.

## 6. 시안이 아닌 참고 자료

조사·문법 후보·화면 지도처럼 화면 모양을 정하지 않는 Artifact다. `기준 시안:`에 쓰지 않는다.

| 링크 | 담은 것 | 상태 |
|---|---|---|
| https://claude.ai/artifact/XDZuufvWNf5uegEZLFwPjK | 폭 조사 — 토스증권·업무 도구의 3840 실측(`#width`) | 참고 |
| https://claude.ai/artifact/LE2788dcegXqusXuWPWuhm | 토스증권·X 375~7680 실측 조사 | 참고 |
| https://claude.ai/artifact/4ggiqy4EjCMAwg5A8L9D2D | 넓은 화면 꼴 후보와 반증 리뷰(흐름 꼴·판 꼴). 규칙의 권위는 `screen-system.md` §4 | 참고 |
| https://claude.ai/artifact/PPdn3KqxH4p1iaLEf6SNCW | 화면 지도 — 모든 화면과 누르는 곳 한 장(12-13) | 참고 |
| https://claude.ai/artifact/C357ZENjgcer6yDkR3tdrH | 파격 기능 참고 조사 | 참고 |
| https://claude.ai/artifact/X5EJAvVhMxhUvVSFsdWFEN | 랜딩 참고 조사(12-17) | 참고 |
| https://claude.ai/artifact/Gs6wD6jqxhmyRRJxXK6Rr4 | 탐색 흐름 참고 조사 | 참고 |
| https://claude.ai/artifact/Jysp3snrN8tKKRT75ifZQ9 | 분석 기획서 버전 3(12-07 사용자 결정) | 참고 |
| https://claude.ai/artifact/7mY3xwQdn1RVTsBVWjhJCU | 급식 입찰 경쟁 조사 | 참고 |
