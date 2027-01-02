---
id: PRODUCT-SCREEN-SYSTEM
status: active
canonical_for: product-information-architecture-and-screen-contracts
last_reviewed: 2027-01-01
review_trigger: product-navigation-core-work-surface-or-visual-language-change
---

# eatbid 화면 체계

이 문서는 eatbid가 어떤 화면에서 어떤 질문에 답하고, 어떤 사실과 상태를 어떤 밀도로 보여 주는지
정의한다. 픽셀 단위 구현 명세나 디자인 시스템 코드의 대체물이 아니다. 분석 수치와 cohort 계약은
[`decision-support.md`](decision-support.md), 제품 capability 순서는 [`roadmap.md`](roadmap.md)가
권위다.

시안과 구현의 대조 결과는 [`notice-design-fidelity.md`](notice-design-fidelity.md)에 기록한다.

## 1. 화면이 만들 경험

eatbid의 화면은 사용자가 값을 대신 받아 가는 곳이 아니라 **확인할 공고를 놓치지 않고, 근거를
검토하고, 자신이 만든 후보와 결정을 당시 상태 그대로 보존하는 업무 공간**이다.

```text
대상 발견
  → 정확한 공고 회차 × 사업자 선택
  → 현재 공고 사실과 분석 근거 확인
  → 사용자 후보 저장
  → 결정 기록
  → NeaT 사용자 확인
  → source 제출·결과 대조
  → 다음 판단에서 복기
```

화면은 이 흐름을 순서처럼 안내할 수 있지만, 내부 상태를 하나의 단계 문자열로 축약하지 않는다.
정정공고, 취소, source 지연, NeaT 확인 취소, 제출값 불일치는 동시에 존재할 수 있기 때문이다.

## 2. 설계 원칙

### 2.1 Calm density

토스식 명료성은 카드 수를 줄이는 장식법이 아니라 **지금 판단할 대상과 다음 행동을 한눈에
구분하는 계층**으로 사용한다. 비드큐에서 채택할 것은 전문 도구의 정보 밀도와 근거 표이고,
추천 구간·자동 산출·차트 클릭으로 값 주입하는 문법은 채택하지 않는다.

1. 한 화면은 한 가지 사용자 질문과 한 가지 주 행동을 가진다.
2. 요약에서 상세로 이동해도 공고 회차·revision·사업자·분석 snapshot을 잃지 않는다.
3. 1층은 현재 사실과 다음 행동, 2층은 비교 근거, 3층은 산식·개별 행·원자료다.
4. 관측 사실, 파생 분석, 사용자 기록을 위치·라벨·색으로 구분한다.
5. 표본 부족, stale, unknown, 정정, 불일치를 상품 결함처럼 숨기지 않는다.
6. 색은 의미를 보조한다. 상태명과 원인을 텍스트로 함께 쓴다.
7. 표와 차트는 같은 근거를 다른 방식으로 보여 주며 서로 다른 계산을 하지 않는다.

### 2.2 맥락 보존

- 전역 shell은 워크스페이스와 사업자 filter를 유지한다.
- 업무 목록에서 사업자 셀을 선택하면 오른쪽 판단 도크가 갱신된다.
- `자세히 분석`은 `workspace_id`, `supplier_party_id`, `auction_attempt_id`, 선택된
  `auction_revision_id`, `analysis_result_id`와 그 결과가 참조한 `mart_build_id`를 유지해 독립 분석
  화면을 연다.
- 뒤로 돌아오면 목록 위치, filter, 선택한 셀, 도크 초안을 복원한다.
- 정정 revision 또는 재입찰 attempt로 넘어갈 때는 같은 대상처럼 조용히 치환하지 않는다.

## 3. 전역 정보구조

| 전역 영역 | 사용자가 묻는 질문 | 기본 화면 | 주 행동 |
|---|---|---|---|
| 투찰 업무 | 지금 어떤 공고·사업자 조합을 처리해야 하는가? | 업무 목록 + 판단 도크 | 검토 시작/계속 |
| 분석 상세 | 이 공고와 비교 가능한 과거 관측은 무엇인가? | 업무 셀에서 여는 분석 surface | 후보 저장 |
| 복기 | 당시 결정과 실제 제출·결과는 어떻게 달랐는가? | 결과 대조 | 복기 완료 |
| 성과 | 업무와 판단 자료가 얼마나 완결됐는가? | 운영 성과 | 누락 보완 |
| 자동화 | 반복 탐색·문서 업무에서 무엇을 줄일 수 있는가? | 후속 capability | 검토/문서 생성 |
| 관리 | 사업자·사용자·정책·연동을 어떻게 관리하는가? | 설정 | 변경 저장 |

초기 전역 navigation은 `투찰 업무 | 복기 | 성과`만 노출한다. 첫 분석 상세는 독립 route를 가지되
정확한 `BidWorkItem`에서만 연다. 최근 분석 대상·saved analysis library의 반복 필요가 확인되기
전에는 맥락 없는 전역 `분석` 메뉴를 만들지 않는다. 구현되지 않은 Enterprise 메뉴도 빈 화면으로
먼저 만들지 않으며 `자동화`와 조직 관리 항목은 해당 roadmap gate가 통과할 때 추가한다.
예외로 하한선 자리(`/floor`)는 사용자의 관심 지역에 묶인 시장 화면이며 반복 필요가 사용자 확인으로 검증됐다
([PDR-0009](decisions/0009-floor-line-place-shows-rule-range-not-prediction.md)). 다른 맥락 없는 분석 메뉴를 늘리는 근거로 쓰지 않는다.

URL: 오늘 `/today`(열린 공고 목록, §10.4), 투찰 업무 `/work`, 복기 `/review`, 성과 `/performance`, 분석 상세
`/work-items/[workItemId]/analysis`. 2026-09 현재 실제로 있는 route는 `/today`와 결정 화면 `/auctions/[auctionId]`이며
`/work`·`/review`·`/performance`는 아직 계획이다.
sidebar를 이 세 항목으로 바꾸는 시점은 `/work` route가 생기는 slice와 같은 변경이며 그 전까지 legacy
`/dashboard/*` 항목과 root redirect를 유지한다.

## 4. 전역 shell

### 위 머리 — 2026-12-08 확정(#281 결정 1, #305)

왼쪽 메뉴를 걷고 위 머리 한 줄로 바꾼다. 이 절이 아래 옛 배치도·`왼쪽 업무 메뉴` 합의를 대체한다.

```text
┌────────────────────────────────────────────────────────────────────────┐
│ ■ eatbid   홈  결과  넣을 공고                             (오) 내 계정 │  52px(맨 위 투명, 내리면 유리)
├────────────────────────────────────────────────────────────────────────┤
│ 화면 제목 · 기준 시각                                                    │
│ 화면 본문                                                               │
└────────────────────────────────────────────────────────────────────────┘
```

- 높이 52(2026-12-16 #971, 사장님 "토스증권 메뉴바는 슬림한데 우리 위 머리는 너무 두껍다"). 토스증권 PC 위 머리 실측(1366·2560 같음):
  높이 52, 아래 선·그림자 없음, 로고 글자 높이 18, 메뉴 14px 굵기 600·누름 칸 36(위아래 8·좌우 12), 검색칸 200×32. 우리는 메뉴
  칸이 이미 같았고 높이 60·로고(표지 26 + 글자 24)·검색칸 36이 두꺼웠다 → 높이 52, 로고 표지 20 + 글자 17, 검색칸 200×32.
  높이는 `--workspace-header-height` 한 곳이 정하고 sticky 자리가 그 값 아래에 붙는다.
- 640보다 좁은 창에서는 메뉴가 머리의 둘째 줄(40)로 내려가 머리가 92다(#1403). 한 줄이면 로고·찾기·계정이 폭을 다 써 390에서 메뉴 자리가 68뿐이라
  이름이 잘렸다.
- 검색칸은 글을 받지 않고 판을 여는 단추다(PDR-0041, #1326). 칸이나 Ctrl K가 화면 위에서 8 떨어진 가운데에 640×600 판을 열고, 1024 아래에서는 `찾기`
  단추가 같은 판을 화면 전체로 연다. 판은 `capabilities/head-search`의 `SearchDialog`(shadcn Dialog + Combobox)이고, 크기는 내용이 바뀌어도 그대로다.
- 맨 위에서는 투명해 바탕 위에 서고, 화면을 내리면 반투명 흰색에 뒤를 흐린 유리로 붙는다(PDR-0035 시안, #1171). 유리는 위 머리 한
  곳에만 쓴다. 스크롤했는지는 `GlassHeader`가 문서 맨 위 1px 표지(IntersectionObserver)로 읽는다 — 스크롤 이벤트도, 끝나지 않는 스크롤
  시간축 animation도 쓰지 않는다.
- 머리 안쪽은 모든 화면에서 한 폭이다(판 꼴 상한 4640, 그보다 좁은 창은 꽉 채움, #1171). 화면마다 머리 폭이 달라 메뉴를 누를 때 머리가
  0.9초 좁아졌다 늘어나던 일(불만 29·30)을 막는다. 문서는 스크롤 막대 자리를 늘 비워(`scrollbar-gutter: stable`) 보이는 폭이 바뀌지 않는다.
- 메뉴는 `홈`·`결과`·`넣을 공고` 셋이고 첫 화면은 홈(`/home`)이다(PDR-0035 결정 1, #1403). 로그인 뒤 첫 화면, 로고, `/dashboard`, 랜딩의
  `내 홈으로`, 운영자의 `사장님 화면`이 모두 홈을 연다. 옛 메뉴(오늘·복기·하한선 자리·시장 자리·성적·심화 분석)는 두지 않는다. 옛 `성적`(`/review`)은
  #1185가 지울 때까지 주소로만 열리고 고객 화면에서 그리로 링크하지 않는다. 옛 심화 분석 탭(`/analysis`·`/analysis/national`·
  `/analysis/today`)은 걷었고(#1509) `/analysis?r=<지역 id>`는 지역 상세(`/analysis/areas/[id]`)로, 그 밖의 셋과 `/floor`는 홈으로
  영구 redirect한다. 메뉴에 없는 `업체 찾기`·`내 지역 최근 30일 낙찰`·`도움말`은
  머리 찾기의 `화면 바로 가기`에 있다.
  결과는 `/results`(`내 공고 | 내 지역 최근 30일 낙찰`)다(PDR-0032). 옛 주소 `/today`는 결과로 가는 영구 redirect다. 정본은 `apps/web/src/shell/layout/nav-config.ts`다.
  지도 화면(`/map`)은 두지 않는다.
- 지금 화면은 `aria-current="page"`와 옅은 회색 바탕·굵은 글자로 표시한다. 파랑은 쓰지 않는다.
- `내 계정`은 계정 메뉴(사업장·로그인·로그아웃)를 연다. 내 계정(`/account`)은 탭 없는 펼침판 한 화면이고
  머리에 제목과 준비 단계가 선다(#1250). 할 일(이용권 없음, 확장 연결 전)이 남은 계정은 계정 단추에 파란 점이 붙는다. 옛 `/setup`은 영구 redirect다.
- 이용권이 없는 계정도 위 머리 메뉴와 찾기 칸이 그대로다(2026-12-19 사장님 결정, #1157 — ADR 0089 사용자 결정 F를 뒤집음). 앞으로 넣을
  공고의 값 칸만 흐리게 가린다(state-words 블러 규칙). 결과 첫 화면(달을 고르지 않은 `/results`)은 이용권과 상관없이 이번 달에 결과 줄도
  개찰 전 줄도 없으면 넣은 공고가 있는 가장 최근 지난달을 연다(#1157). 달 칩은 이번 달도 달을 실어 눌렀을 때 그 달에 머문다.
- 폭 정책 — 꼴 문법(2026-12-16 #971, 사장님 확정 — 2026-12-10 #569의 왼쪽 정렬과 폭 종류 wide·fill을 대체): 화면은 375부터
  7680(TV 다섯 대)까지 폭이 바뀌면 스스로 늘고 준다. 넓은 창에서 "가운데 작은 덩이 + 양옆 빈칸", "한 줄이 끝까지 늘어남", 판 안의
  "정보 없는 가로 빈칸"을 남기지 않는다. 확정 시안(core9)의 부품·칸·글자·간격은 그대로이고 폭에 따른 배치만 꼴이 정한다.
  참고 조사(토스증권·X 375~7680 실측): https://claude.ai/artifact/LE2788dcegXqusXuWPWuhm, 꼴 후보와 반증 리뷰 두 회차:
  https://claude.ai/artifact/4ggiqy4EjCMAwg5A8L9D2D
- **꼴은 둘이다.** 글자(13·15·22·32)·줄 높이(40)·간격(12·16·32)은 폭과 상관없이 시안 값이다. 폭이 늘면 내용이 제 폭까지 늘고 →
  곁 칸을 펴고 → 흐름이나 판을 나눠 옆에 세운다. 글 한 줄은 960을 넘지 않는다.

  | 꼴 | `PageFrame width` | 늘어나는 것 | 넓을 때 | 바닥글 안쪽 |
  |---|---|---|---|---|
  | 흐름 | `narrow` 672 / `flow` 1360 | 본문 한 줄이 내용이 실제로 채우는 폭(넣을 공고·결과 한 줄 약 1340)까지 | 줄기를 갖춘 화면(`streams`)은 창 2277부터 목록을 줄기(1080~1360)로 나눈다(3369 셋, 4461 넷, 5553 다섯, 6645 여섯 — 목록 판 경계 + 판 안쪽 24 + 틀 여백 64 + 스크롤 막대 17 — 지금 막대 자리는 늘 비운 8이라 9px 여유). 띠마다 틀이 줄기 k개 덩이(1360×k + 12×(k-1) + 24)까지 펼쳐지고, 목록이 짧으면(줄기당 8자리) 채울 수 있는 줄기 수에서 멈춘다. 곁 칸(360)은 본문이 1360에 닿은 뒤 편다 | 1360 가운데, 줄기로 펼치면 그 덩이 가운데 |
  | 판 | `panels` | 판이 제 최대 폭(그림 2000·표 1600·좁은 목록 640)까지 | 판이 한 줄에 서고, 다 늘면 덩이째 가운데. 없는 판을 지어 채우지 않는다 | 꽉 채움 |

- **폭 단계.**

  | 폭 | 흐름 꼴 | 판 꼴 |
  |---|---|---|
  | 375·768 | 본문 한 칸, 표는 두 줄 꼴, 왼쪽 곁 칸은 "거르개" 단추 → 시트 | 판이 위에서 아래로 하나씩 |
  | 1024 | 본문이 폭을 다 씀, 왼쪽 곁 칸(조건·메뉴)은 여기서 펼침 | 레일 + 상세 판 아래로 쌓임 |
  | 1366 | 본문 1302(지금 확정 시안과 같음) | 레일 + 상세 |
  | 1920 | 본문 1360 멈춤, 곁 칸 있는 화면은 1796부터 곁 칸 360 | 상세 판 둘이 나란히 |
  | 2560 | 줄기 화면은 줄기 둘(1360씩 덩이 2756 가운데) | 판 셋까지 한 줄 |
  | 3840·5120 | 줄기 셋·넷 | 판이 제 최대 폭에 닿고 가운데 |
  | 7680 | 줄기 여섯, 바깥 여백 32 | 바깥 여백 각 20% 아래가 되게 판 최대 폭을 정함 |

- **화면별 배정(사장님 확정 2026-12-16 — 결과 B, 넣을 공고 A, 심화 분석 A).**

  | 화면 | 꼴 | 지금 | 화면을 지을 때 할 것 |
  |---|---|---|---|
  | 넣을 공고 | 흐름 + 줄기 + 오른쪽 곁 칸 | `flow streams`, 마감 묶음 목록이 2277부터 줄기로 나뉘고(목록이 짧으면 덜 나뉨), 끊긴 묶음 머리를 다음 줄기 맨 위에 다시 세우며 재공고 하위 줄은 앞 줄과 같은 줄기 | 곁 칸 "오늘 진행"(값 채움·eaT에 들어감)은 확장 관측 장부 operation(#904)이 생기면 1796부터 곁 칸에 편다 |
  | 결과 | 흐름 + 줄기(곁 칸 없음) | `flow`. 옛 결과(`/today`)는 사업장이 열로 늘어나는 표라 줄기로 나누지 않음 | 확정 시안 R3 결과 화면이 개찰일 흐름을 줄기로 나눈다 |
  | 공고 상세 | 판 | `panels`, 개찰 전 판은 2400부터 그림 2000·표 1600·낙찰 업체 640 최대 폭으로 한 줄, 다 늘면 가운데 | 그림 판 폭은 점 수에 맞춰 멈춘다(점 하나당 최대 120, 최소 560). 지난 낙찰 표는 칸마다 폭을 나눈다 |
  | 학교·지역·업체 상세 | 판 | 학교 상세는 `flow`(구현 조각이 옮긴다) | 판 셋 + 최대 폭 + 가운데(학교 상세 세 칸이 본보기). 긴 목록은 첫 20건 + "N건 더 보기"(업체 상세 249건이 세로 13258이던 문제) |
  | 성적 | 판 | `panels`(#1073, 사장님 2026-12-16 '틀만 가운데면 실패'). 운영자 업체 둘러보기는 판 폭 1800부터 다시 계산한 성적 칸(넓은 표)과 업체 판을 3:2로 나란히 판 폭 전부를 쓴다. 보여 주기에서 업체 판이 빠지면 성적 칸 하나가 125rem까지 늘고 가운데. 사장님 화면(사업장별 요약 표·사업장 판)은 150rem까지 늘고 가운데 — 표 하나가 그보다 넓으면 줄 안 빈칸이 판의 1/4을 넘어서다. 그래서 4000 넘는 창의 바깥 여백은 달 추이 줄기(#976)가 갚는다. 사업장별 성적 표는 모든 칸에 폭을 주어 남는 폭을 칸마다 나눔 | 달 추이를 줄기로 |
  | 업체 찾기 | 흐름(왼쪽 곁 칸 = 검색 조건) | — | 1024부터 조건을 왼쪽 곁 칸에 |
  | 운영 화면 | 흐름(왼쪽 메뉴가 왼쪽 곁 칸) | `flow` | 넓은 창 줄기 |
  | 운영 업체 세 화면(전화할 곳·업체 찾기·업체 한 곳, #1676·#1689) | 판 | `panels`. 전화할 곳은 다음에 전화할 업체 판과 순서 표 판이 함께 넓어지고, 업체 찾기는 지역·품목 판과 업체 판이 나란히 선다. 업체 한 곳은 공고 표와 사실·일 칸이 나란히 서고, 일 칸은 그 칸의 폭에 따라 한 열 → 두 열 → 세 열로 나뉜다 | 업체에 보낼 기록(#1642)이 생기면 업체 한 곳의 왼쪽 자리로 |
  | 약관 | 흐름(읽는 글 672) | `narrow` | 바깥 여백 20% 기준의 예외(글을 넓히면 읽기 어렵다) |
  | 내 계정(`/account`) | 펼침판 | 다섯 칸 — 윗줄 `사업장`·`크롬 확장`, 아랫줄 `이용권`·`로그인과 연락처`·`도움말`(PDR-0038 결정 1, #1250). 한 창에 다 서고 문서 높이는 펼쳐도 그대로다. 좁은 창에서는 칸이 세로로 쌓이고 펼친 칸이 화면을 덮는다 | 지난 리포트(#1092)가 생기면 여섯째 칸 |

- **위 머리는 꼴을 따르지 않는다(#1171).** 한때(#971) 위 머리 안쪽도 보이는 틀의 꼴을 따라 흐름 화면과 판 화면 사이를 옮기면 넓은 창에서
  메뉴가 그 꼴의 자리로 옮겨 갔다. 새 화면 뼈대가 다 뜬 화면과 다른 꼴을 쥐는 동안 머리가 좁아졌다 늘어나 사장님이 흔들림으로 짚었고(불만
  29·30), PDR-0035 시안의 머리는 꽉 찬 한 폭이다. 그래서 로고는 늘 틀 여백 자리에 서고, 판 꼴·줄기로 펼친 흐름은 화면 제목과 한
  세로줄, 가운데 선 흐름·narrow 화면은 넓은 창에서 제목이 로고보다 안쪽이다(토스증권·Vercel과 같은 꼴, 조사
  https://claude.ai/artifact/Hysxso7cwbC6rxFT8tDYrY). 바닥글 안쪽은 지금처럼 보이는 틀의 꼴을 따른다 — 흐름은 1360 가운데, 판과 줄기로
  펼친 흐름은 여백까지 꽉 채움. Cache Components가 보관하는 숨은 화면 사본은 바닥글 꼴을 고르지 않는다.
- **곁 자리.** 곁 칸은 자기 폭을 `--shell-aside-start`·`--shell-aside-end`에 싣고, 바닥글은 그 폭을 뺀 칸에서 꼴을 계산한다. 위 머리는 곁 칸
  위까지 걸친 한 폭이라 곁 칸을 열고 닫아도 움직이지 않는다.
  지금 곁 칸은 xl 이상의 오른쪽 보조 패널(320, `--shell-dock-width`) 하나다. 곁 칸은 위에 붙어 함께 내려온다(sticky).
- **구현.** 숫자는 `eatbid.css` 토큰(`--container-narrow`·`--container-flow`), 꼴·줄기 경계·좌우 여백(`--shell-gutter`)·곁 자리는
  `workspace-layout.css` 한 곳이 정한다. 폭 판정은 틀·목록 container 질의이고 JS로 창 폭을 재지 않아 첫 그림부터 제자리다(CLS 0).
  즉시 반영 목록(`LiveList streams`)은 목록 길이가 허락하는 줄기 수(`data-streams-max`)까지 자리를 서버 render에서 미리 계산해 CSS
  변수로 싣고(가로 자리도 transform) container 질의가 줄기 수를 고른다. 줄기 경계는 줄이 새로 끼면 다시 나뉘어 줄기 끝 줄이 다음
  줄기 맨 위로 옮겨 간다 — 한 줄기에서 줄이 한 칸 내려가는 것과 같은 의도된 움직임이고, 읽는 동안에는 새 줄을 붙든다. 화면이 `mx-auto`·`max-w-`·`px-`로 틀을 다시 짓지 않는다. `PageFrame`의 `width`는 기본값이 없는 필수 값이다.
- **검증.** `e2e/layout-grammar.spec.ts`가 375~7680을 64px 간격으로 훑으며 가로 넘침, 본문 칸 기준 바깥 여백 각 20%(보이는 글·그림·판 면을
  합친 범위), 1024부터 판 안 한 줄의 이웃한 두 글 사이 빈칸 ≤ 판 폭 1/4(값 없는 `–` 줄 제외), 글 문단 960, 줄기 목록 자리 겹침을 잰다.
  아직 규칙을 갖추지 못한 화면은 그 시험 머리의 `PENDING` 목록에 까닭과 함께 있고 줄어들기만 한다. `e2e/layout-width.spec.ts`는
  1366~3840에서 틀·머리 자리(모든 화면 한 자리), 내용 폭, 좌우 대칭, 판 꼴·줄기 화면의 로고와 제목 x, 메뉴 이동 뒤 머리 자리를 잰다.
- **기획 규칙(사장님 2026-12-16 "기획할 때 조사 단계부터 화면 폭과 비율을 항상 다뤄라").** 참고 조사는 사례마다 375~7680(21:9 3440·
  32:9 5120 포함)에서 무엇이 늘고 무엇이 고정인지 실측 숫자로 적고, 새 화면은 흐름·판 꼴을 먼저 정해 회색 구조를 375·1366·2560·7680
  네 폭으로 그리며, 화면 PR은 넓은 폭 스크린샷(2560, 판 꼴이면 3840 이상)과 `꼴` 줄을 남긴다(디자인 리뷰 게이트, #973 뒤 PR부터).
  폭 훑기 시험은 `test:e2e:today`로 PR CI에서 돈다.
- 첫 방문 랜딩(#478)만 머리·틀·바닥글을 1280(`--container-landing`)에서 멈춰 가운데에 세운다(`PublicShell width='landing'`).
  구역마다 창 폭 바탕 띠가 있고 히어로가 그 안을 두 칸으로 나누므로 글과 그림을 한 덩이로 묶는다.
- 로그인(`/login`)과 이용 신청 상태(`/login/received`)는 위 머리와 화면 틀을 쓰지 않는다. 왼쪽(좁은 창에서는 위)에 로그인 칸, 그 옆에 홈과 같은 색의 큰 칸 하나와 다음 장면이 기다리는 좁은 칸 둘이 선다. 자리와 크기는 창의 폭·높이만으로 정하고(`login/_components/login-stage.css`, #1428·#1632), 넓은 창에서는 그림이 남는 폭을 모두 쓴다. `/login`에는 `loading.tsx`를 두지 않는다 — 첫 HTML에 완성된 칸이 실리는데, 두면 그 칸이 스크립트가 돌 때까지 숨는다(`login-static.spec.ts`가 검사한다). `/setup`은 2026-12-17에 걷을 화면에서 빠져 판 꼴로 다시 지었고(#1065, ADR 0075 고친 사실), 12-18에 `/account` 사업장 탭으로 옮겼다(#317). 처음 `시작하기` 카드만 한 덩이 카드라 읽기 좋은 폭(28rem)에서 멈춘다.
- 시안의 검색칸 `학교 이름이나 공고로 찾기…`는 받을 화면·조회와 함께 #321이 더한다. 받을 곳 없는 입력칸을 먼저 두지 않는다.

#### 옛 배치(왼쪽 메뉴) — 기록

데스크톱 기준 shell은 다음 네 영역으로 구성한다.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ eatbid  [워크스페이스 ▾] [사업자: 전체 ▾]          검색     수집상태  계정 │
├──────────────┬───────────────────────────────────────────────────────────────┤
│ 투찰 업무    │ page title · 기준시각 · page action                         │
│ 복기         ├───────────────────────────────────────────────────────────────┤
│ 성과         │                                                               │
│              │                         page body                             │
│              │                                                               │
│ 관리         │                                                               │
└──────────────┴───────────────────────────────────────────────────────────────┘
```

- 전역 사업자 filter는 보기를 좁힐 뿐 사용자 상태의 identity를 바꾸지 않는다.
- `수집상태`는 초록 점 하나가 아니라 `현재 공고 12분 전 · 과거 분석 03:10 기준`처럼 두 freshness를
  분리해 보여 준다.
- 숫자·공고명·기관명 전역 검색은 source label을 찾아 내부 ID로 이동하며 문자열을 identity로 쓰지 않는다.
- page title 오른쪽에 해당 화면의 `as_of` 또는 마지막 동기화 시각을 둔다.

### 공통 셸의 2026-09-08 합의

기존 왼쪽 업무 메뉴를 유지하고 분석할 때 접어 폭을 확보한다. 설정의 세부 메뉴는 설정 화면 내부가
소유하며 오른쪽에 전역 메뉴 계층을 복제하지 않는다. 오른쪽 관심·최근 본·내 공고는 보조 목록이며
현재 공고 정보·선택 회차 기록과 한 번에 하나의 보조 공간을 사용한다.

브라우저 viewport가 `xl`(1280px) 미만이면 오른쪽 도구 줄 자체를 숨겨 본문에 폭을 돌려준다(2026-09-10 EAT-154, §11).
본문 폭의 경계값은 이 하나뿐이다 — 1200과 1280을 함께 적어 두었던 동안 구현이 둘로 갈렸다(2026-09-16 회전, EAT-229).
상단 진입으로 목록을 열고, 차트 점이나 표의 기록 선택은 해당 회차 상세를 Sheet로 연다.
닫아도 선택 회차·차트 확대·표 스크롤은 보존한다. 조회 범위에서 제외된 회차 선택은 해제한다.
넓은 화면에서는 공통 레이아웃의 오른쪽 끝에 보조 패널을 사용하며 차트 확대 자체는 모달로 만들지 않는다.

#### 전체 폭과 전역 배치 — 같은 날 사용자 재확인

오른쪽 메뉴의 전역성은 앱 공통 탐색 정책이고, 분석 화면의 좌우 여백 제거는 해당 화면의 지면 정책이다.
두 정책을 결합해 공고 내부의 오른쪽 메뉴나 별도 중앙 여백을 만들지 않는다. 전역 메뉴는 페이지가
바뀌어도 유지하며, 현재 공고·선택 회차의 맥락 도구와 상세 내용만 해당 화면 수명주기를 따른다.

공고 분석은 기본 보기부터 좌우 바깥 여백과 최대 폭 제한 없이 가용 폭을 모두 사용한다.
글자·차트 축·조작 영역의 내부 여백은 유지한다. 홈·설정은 화면 목적에 맞는 읽기 폭을 유지한다.
차트 `크게 보기`는 브라우저 콘텐츠 뷰포트 전체를 사용한다(EAT-214, 2026-09-14 사용자 재확정).
공통 헤더·사이드바·도구 줄과 바깥 여백·최대 폭을 없애고, 작은 제목·조건·범례·닫기 영역을 제외한
가로·세로 공간을 차트에 준다. 흐름은 같은 캔버스와 필터·축·선택 상태를 유지하고, 분포 Popup도
같은 전체보기 프레임으로 네 변을 채운다. 휴대폰과 낮은 창에서도 진입과 크기 재측정을 제공한다.
전체보기의 현재 공고·선택 회차 진입은 차트 상단의 `상세 보기`에 두며, 열린 상세는 뷰포트 안의
같은 보조 영역을 쓴다. Escape·닫기·뒤로 가기는 보던 조건과 초점을 복원한다.

공고·기록 도구와 펼친 상세는 `ApplicationShell`의 공통 오른쪽 영역에 둔다. 중앙 공고 제목·필터보다
아래에서 시작하는 route 내부 aside는 이 배치의 구현으로 보지 않는다. 도구 줄 64px, 상세 320px를
기준으로 공통 헤더 아래부터 viewport 하단까지 배치하고 닫힌 상세는 너비를 차지하지 않는다.
일반 보기의 작은 화면 진입도 공통 헤더에 둔다. 차트 전체보기에서는 위의 상단 진입을 사용한다.

공통 레이아웃은 표시 위치와 크기만 소유한다. 선택한 회차·조회·명단은 공고 route가 소유하고,
과거 회차 선택은 중앙의 분석 대상 공고를 바꾸지 않는다. 다른 route로 떠나면 해당 공고의 도구와
상세는 해제한다. 전역 바로가기의 실제 데이터 기능은 별도 연결 단위다.

이 배치는 코드 구조 계획 검토 후 사용자의 실행 승인으로 dev에 연결했다. 구현 상태와 검증 순서는
[`workspace-dock-implementation.md`](workspace-dock-implementation.md)가 기록한다.

이번 실제 구현은 확인된 현재 공고와 회차 명단부터 연결한다. 관심·최근 본·내 공고는 각각의
canonical 사용자 상태/업무 조회 계약이 준비된 뒤 제공한다. 미구현 목록을 실제 데이터처럼
채우거나 레거시 local mark를 새 사용자 상태 SSOT로 가져오지 않는다.

## 5. 핵심 업무 표면: 목록 + 판단 도크

### 5.1 목록의 grain

한 행은 `AuctionAttempt`이며, 현재 `Workspace`에서 사업자 열의 한 셀은 하나의
`BidWorkItem(Workspace × SupplierParty × AuctionAttempt)`이다. 초기 고객의 1~3개 사업자는 열로
비교할 수 있고, 사업자가 많아지면 열을 무한히 늘리지 않고 선택한 사업자 집합 또는 row expansion을
사용한다.

| 열 | 항상 보이는 내용 | 정렬/필터 |
|---|---|---|
| 공고 | 기관, 공고명, 차수, revision/정정 표시 | 기관·품목·신규/정정/재입찰 |
| 마감 | 남은 시간과 절대 시각 | 마감 임박순 |
| 확정 사실 | 품목군, 기초금액, 명시 하한, source 참가제한지역 요약 | 금액대·품목·공고 제한지역 |
| 자료 상태 | 최신 검증본/갱신 지연/새 자료 검증 중/자료 격리와 이유 | 검증 자료만/갱신 필요 |
| 사업자 A..C | 파생한 다음 행동과 값 기록 존재 여부 | 미검토·재확인·NeaT 확인·대조 |

사업자 셀은 `값 입력란`이 아니다. 셀 선택은 현재
`Workspace × SupplierParty × AuctionAttempt`의 `BidWorkItem`과 선택된 `AuctionRevision`을 잠그고
판단 도크를 연다. 목록에서 값을 바로 수정하면 잘못된 사업자·revision에 기록할 위험과 분석 근거를
건너뛰는 위험이 크므로 inline price edit을 허용하지 않는다.

사업자 상태 filter는 quantifier를 반드시 표시한다.

| filter scope | 의미 |
|---|---|
| 선택 사업자 | 현재 선택한 사업자 셀만 판정한다. |
| 하나라도 | 보이는 사업자 중 하나 이상의 셀이 조건에 맞으면 행을 반환하고 매칭 셀을 강조한다. |
| 모두 | 보이는 모든 사업자 셀이 조건에 맞을 때만 행을 반환한다. |

행은 매칭 셀 중 가장 긴급한 다음 행동, 그다음 최단 마감으로 정렬한다. 결과 수는
`27개 공고 · 54개 사업자 판단`처럼 행과 셀을 함께 표시한다. 공고 제한지역은 source 사실일 뿐
특정 사업자의 전체 자격 판정이 아니며, 사업자별 확인 결과는 각 셀과 도크에서만 보여 준다.

### 5.2 판단 도크

판단 도크는 넓은 데스크톱에서 오른쪽 420~480px의 독립 sticky surface다. 목록 scroll과 무관하게
선택한 target과 현재 주 행동을 유지하며, 다른 셀을 누르면 저장하지 않은 변경을 명확히 처리한 뒤
target을 바꾼다.

```text
┌ 판단 도크 ─────────────────────────────┐
│ 기관 · 공고/차수              [원문]   │
│ 사업자 B · revision 3 · 마감 2시간 14분│
│ [정정: 재확인 필요]                    │
├ 현재 사실 ─────────────────────────────┤
│ 기초금액     명시 하한     지역 확인    │
├ 현재 규칙 사실 ────────────────────────┤
│ 원문 하한 · selected revision · 산식    │
├ 과거 관측 분포 ────────────────────────┤
│ cohort 요약 · n · 기간 · as_of         │
│ 압축 분포 · 자료 품질     [자세히 분석] │
├ 내 후보 ───────────────────────────────┤
│ blue marker A/B/C · 저장 결과 상태     │
│ A [             ]  B [             ]   │
│ [후보 저장 · 현재 primary]             │
├ 결정 ──────────────────────────────────┤
│ ( ) 투찰  ( ) 참여하지 않음            │
│ 선택 후보/값 · 근거 메모               │
│                  [결정 기록 · 비활성]   │
└─────────────────────────────────────────┘
```

- 분석은 접힌 보조 링크가 아니다. cohort, `n`, `as_of`, freshness, 작은 분포, 품질 경고를 기본 노출한다.
- 후보 저장과 결정 기록은 분리한다.
- 한 시점의 primary action은 하나다. 미저장 후보가 있으면 `후보 저장`, 저장 후보가 있고 결정이
  없으면 `결정 기록`, 정정 후에는 `변경 확인`, 결정 후에는 `NeaT 입력 확인`만 primary가 된다.
- `참여하지 않음`도 이유를 가진 유효한 decision content다.
- `NeaT 입력 확인`은 결정 기록 이후 별도 사용자 행동이며 `제출 완료`라고 부르지 않는다.
- source-observed 제출과 결과는 사용자가 수정할 수 없는 대조 영역에서만 표시한다.

## 6. 첫 구현 화면: 분석 상세

### 6.1 한 판단 질문, 두 근거 렌즈

> 이 기관 자체의 이전 회차는 시간순으로 어떻게 움직였고, 이번 공고와 비교 가능한 집단에서는 값이
> 어떻게 분포했으며, 같은 measure로 사용자가 직접 적은 후보는 각각 어디에 놓이는가?

첫 렌즈는 exact `Organization`의 이전 `AuctionAttempt`를 산점도와 표로 보여 준다. 두 번째 렌즈는
사전 등록 cohort policy의 selected member set을 값의 분포로 보여 준다. exact 기관 이력과 fallback으로
넓어진 비교집단을 같은 표본처럼 합치지 않는다.

이 화면의 주 행동은 `후보 저장`이다. `결정 기록`은 판단 도크로 돌아간 뒤 수행한다. 분석 화면에
`이 값으로 투찰` 또는 NeaT 이동과 결합된 CTA를 두지 않는다.

### 6.2 데스크톱 wireframe

리뷰 가능한 시각 자산은 아래 PNG와 [편집 가능한 SVG](mockups/analysis-detail-v1.svg)에 둔다. 화면 안의
기관명, 수치와 시각은 interaction과 정보 위계를 검토하기 위한 예시이며 실제 분석 결과가 아니다.

V1은 둥근 카드를 세로로 쌓는 dashboard가 아니라 **연속형 research workbench**를 사용한다. target과
revision은 compact context header에 고정하고, exact 기관 이력·연결 표·비교집단 분포는 하나의 evidence
surface에서 divider로만 구분한다. 후보는 340–400px sticky 판단 rail이 소유한다. source 관측은
neutral/slate, 저장 후보와 사용자 행동만 blue를 사용한다.

#### 신뢰 UI 계약

신뢰의 목표는 확신을 연출하는 것이 아니라 사용자가 결과의 적합성과 한계를 스스로 판단하는
`calibrated reliance`다. 분석 상세는 다음 조건을 동시에 만족해야 출시 가능한 화면으로 본다.

1. 모든 요약 수치와 chart mark는 같은 `AnalysisEvidenceContract`의 구성 행으로 내려간다.
2. chart point와 표 행은 같은 `auction_attempt_id`와 selected revision을 공유하며 양방향으로 강조한다.
3. 첫 화면에는 기술 ID 대신 `원본 확인 건수 / 결과 미확인 / 누락 / 마지막 검증 시각`을 평문으로
   표시한다. source release, mart build, computation version과 raw lineage는 `분석 기준 상세`에서 연다.
4. `현재 공고 사실`, `과거 관측`, `사용자 후보`, `기존 결정`을 같은 값이나 revision namespace로
   합치지 않는다.
5. 시간 이력, 비교분포, 원자료는 한 evidence surface의 명시적 관점 전환으로 제공한다. V1 기본 관점은
   exact 기관 시간 이력과 연결 표이며 한 화면에 핵심 chart를 둘 이상 경쟁시키지 않는다.
6. 후보 overlay는 기본값이 꺼짐이다. 사용자가 `후보 겹쳐 보기`를 켜고 저장된 candidate revision이
   현재 공고 revision과 비교 가능할 때만 blue marker를 표시한다.
7. 과거 관측을 미래 예정가, 낙찰확률, 추천값 또는 안전구간으로 해석하지 않는다. 이 한계는 판단 rail을
   설명판으로 만들지 않고 `분석 기준 상세`, 표본 gate와 후보 비교 결과가 필요한 순간에 표시한다.
8. 분석 화면의 주요 행동은 근거 확인과 후보 저장이다. 다음 단계 CTA는 근거보다 강한 색·크기·위계를
   갖지 않으며 `결정 기록`과 `NeaT 사용자 확인`을 합치지 않는다.
9. 기본 표는 최근 6~8건을 보여 주고 전체 member·제외 member·machine-readable data로 이동할 수 있다.
10. stale, partial, quarantine, mapping unknown, 표본 gate 실패는 badge 장식이 아니라 범위·영향·다음
    행동을 포함한 문장으로 설명한다.

![분석 상세 V1 화면 시안](mockups/analysis-detail-v1.png)

```text
┌ compact target header ────────────────────────────────────────────────────┐
│ OO학교 · 축산물 · 공고 2차 · 사업자 B · 공고 revision 3 · 마감 · 원문   │
├ 정정/자료 상태 ───────────────────────────────────────────────────────────┤
│ 기존 결정은 revision 2 기준 · 현재 revision의 원문 사실 재확인 필요      │
├─────────────────────────────────────────────────┬─────────────────────────┤
│ evidence surface                                │ 판단 rail · sticky       │
│ 분석표본 34 · raw 연결 34 · 수집대사 · 검증시각│ 저장 후보 A · 후보 C-4  │
│ [기관 시간 이력] [비교집단 분포] [전체 원자료] │ [후보 겹쳐 보기: 꺼짐] │
│ [정확한 기관][김해시 맥락] [축산][하한90]      │ target과 후보 계약 상태 │
│ [12개월][24개월][전체] · 고정: 방식/금액대     │ 저장 ≠ 결정 ≠ NeaT      │
│                                                 │                         │
│ 기관 시간 이력 · 전체 범위 chart                │ 후보 A · 사용자 직접 입력│
│ 참여 수 band                                     │ 저장된 후보 근거 위치    │
│ ↕ 같은 AuctionAttempt                           │ [후보 저장]              │
│ 최근 근거 6–8행                                  │ [12개월][24개월][전체]  │
│ ↕ 선택 관측 inspector                           │ 기관·하한·방식·결과 건수│
│ 보존 원본 · source revision · raw lineage       │                         │
│                                                 │ current/candidate/       │
│ chart는 패턴, 표와 원문은 정확값을 확인          │ decision revision 분리   │
│                                                 │                         │
└─────────────────────────────────────────────────┴─────────────────────────┘
```

### 6.3 정보 3층

| 층 | 기본 노출 | 목적 |
|---|---|---|
| 항상 보임 | workspace/target attempt/revision/supplier, 현재 규칙 사실, exact 기관 이력의 scope·`n`·기간·freshness, 시간 산점도와 연결 표, requested/selected cohort와 완화 차원, 포함·제외 수, `as_of`, 분포, 후보, 주요 경고 | 결정을 위한 최소 근거 |
| 펼침 | 전체 cohort predicate, 거절한 fallback, 제외 사유, 기술통계, 공식/산식, 버전 이력, 개별 근거 표 | 해석과 검증 |
| 원자료 | source 문서, raw hash, run/publication, selected revision, code/formula version | 재현과 감사 |

요약을 펼쳐도 다른 snapshot을 조회하거나 UI에서 재계산하지 않는다. 각 층은 하나의
`AnalysisEvidenceContract`를 다른 밀도로 렌더링한다.

### 6.4 기관 이전 기록: 시간 산점도와 연결 표

기관 이력은 옛 web 분석판의 좋은 자산을 계승하되 의미와 행동을 고친다. 옛 `dashboard/analysis` 분석판과
`time-dot-chart`는 2026-09-10 main에서 legacy 화면 잔재로 제거됐다(commit `17672c64`). 그 뒤를 이은 결정 화면의
흐름 차트와 이력 표도 2026-09-27 공고 상세 전환(EAT-224)에서 지웠다. 그 뒤를 이은 상세의 추이 그림과 전체 개찰 이력도
2026-12-08 공고 상세를 사실 판·사업장 값·명단으로 다시 지으며(#314) 걷었다. 공고 상세는 더 이상 기관 이력을 그리지 않는다.
2026-08-31 옛 로컬 화면에서 김해율하유치원은 전체 88회, 축산물 34회의 source-observed 기록을 제공했다.
이 수치는 현재 구현 확인 예시이며 target architecture의 고정 fixture가 아니다.

- X축은 개찰일, Y축은 source-observed `award_bid_rate`이며 점 하나가 하나의 `AuctionAttempt`다.
- 기본 scope는 target과 같은 exact `Organization`, 검증된 품목 코드, 하한 measure와 사전 등록 기간이다.
- evidence surface 상단의 filter strip은 target 공고나 candidate를 바꾸지 않는다. 검증된 근거 렌즈,
  품목 코드, exact 하한과 사전 등록 기간을 선택하며, 적용하면 기존 mart build를 참조하는 새
  `analysis_result_id`를 조회한다. client-side로 현재 chart의 member·`n`·통계를 다시 계산하지 않는다.
- `전체 품목 보기`는 기관의 발주·결과를 탐색하는 보기에만 허용한다. 품목별 점과 count를 분리하고
  통합 평균·대표구간·연결선·후보 위치를 제공하지 않는다.
- 선택한 품목이 target 공고 품목과 다르면 candidate overlay를 사용할 수 없으며, target context는 상단에
  계속 고정한다.
- 단일 품목·동일 하한으로 고정된 경우에만 시간 순서를 돕는 얇은 선을 잇는다. 회귀선·예측선·추세
  판정으로 부르지 않는다. 여러 품목 또는 하한이 섞이면 선을 제거하거나 하한별 panel로 분리한다.
- 참여 수는 공통 시간축의 별도 보조 band에 두고 낙찰 투찰률 Y축과 합치지 않는다.
- 극단값은 삭제하지 않는다. 중심 범위를 확대할 때는 `범위 밖 N건`과 `전체 범위 보기`를 함께 제공한다.
- 저장 후보는 명시적 blue line/marker로만 겹친다. 미저장 후보는 표시하지 않는다.
- chart point와 표 행은 같은 `auction_attempt_id`·selected revision을 공유한다. hover/focus/선택은 서로
  강조하고 회차 상세·원문을 열 수 있지만 후보 입력값을 바꾸지 않는다.

기관 이력 표의 기본 열은 다음과 같다.

| 열 | 내용 |
|---|---|
| 개찰일 | source 결과가 관측된 날짜 |
| 품목 | 검증된 품목 코드의 표시명 |
| 기초금액 | source-observed 금액과 단위 |
| 하한 | target과 비교 가능한 source measure |
| 관측 낙찰 투찰률 | source-observed `award_bid_rate` |
| 낙찰업체 | source-observed `SupplierParty` 표시명 |
| 참여 | source에서 관측 가능한 참가 수와 관측 상태 |
| 선택 사업자 투찰 | 정확한 supplier·submission 연결이 있을 때만 표시 |
| 근거 | 원문, selected revision, publication/raw lineage |

현행 화면의 `점/낙찰률 클릭 = 산출기 적용`은 계승하지 않는다. 차트와 표는 evidence selection이고 후보
작성은 별도 사용자 행동이다.

#### 6.4.1 필터 interaction 계약

필터는 부가 설정이 아니라 현재 화면의 모든 숫자가 어떤 member set을 사용하는지 선언하는 첫 번째
reading group이다. 후보 rail 안에 숨기지 않고 탭 바로 아래, chart와 trust strip보다 위에 둔다.

```text
[정확한 기관 이력] [김해시 소재 기관 맥락]
품목 [축산물 ▾]  하한 [90 ▾]  기간 [24개월 ▾]
고정 비교조건  학교·축산물·동일 방식·금액대 5천만~1억원      [비교 기준]

원천 후보 77 → 계산 가능 53 → 포함 49 → 제외 28
2026-08-31 03:18 분석 기준 · 마지막 검증 원천 03:10
```

| control | 기본값 | 화면 효과 |
|---|---|---|
| 근거 렌즈 | 정확한 target 기관 | exact 기관과 지역 context를 별도 result/tab으로 유지한다. `김해시`는 기관 소재 행정코드 mapping이 검증됐을 때만 노출한다. |
| 품목 | target의 검증 품목 | chart·표·trust funnel·선택 회차를 함께 갱신한다. 전체 품목에서는 품목별 facet만 제공하고 후보 overlay를 끈다. |
| 하한 | target의 exact 하한 | 다른 하한은 별도 panel/result다. 서로 다른 하한을 선으로 연결하거나 하나의 대표범위로 요약하지 않는다. |
| 기간 | policy 기본 preset | `12개월/24개월/전체`처럼 등록된 기간만 사용하고 응답의 실제 시작·종료일을 함께 표시한다. |
| 고정 비교조건 | target/policy | 조달 방식·가격 방식·금액대·기관유형을 필터 뒤에 숨기지 않는다. V1은 자유 조합 UI가 아니라 적용값과 완화 여부를 읽게 한다. |
| 내 실제 투찰 표시 | 꺼짐 | target supplier와 연결된 source-observed submission만 sparse marker로 겹친다. cohort와 `n`은 바뀌지 않는다. |
| 재구성 2등 표시 | 꺼짐 | 검증된 complete bid-list 회차에만 marker를 추가한다. 차트 기본 measure나 비교집단 summary를 바꾸지 않는다. |

필터 적용은 원자적이다. 새 결과가 준비되는 동안 filter label만 먼저 바꾸거나 이전 chart와 새 표를
섞지 않는다. 새 결과가 0건이면 자동으로 기간·품목·지역을 넓히지 않고 `적용 조건에서 비교 가능한
기록이 없음`과 reason별 제외 건수를 표시한다. 뒤로가기는 이전 `analysis_result_id`와 선택 관측을
복원하되 candidate revision을 되돌리거나 새로 만들지 않는다.

현재 filter result의 member set은 다음 모든 위치에서 같아야 한다.

- trust funnel의 candidate/eligible/included/excluded count
- 시간 chart와 참여 수 band
- 값 분포와 summary gate
- 최근 근거 표와 전체 포함/제외 표
- 선택 회차 inspector
- 선택 사업자 source submission overlay
- 검증된 경우의 `재구성 2등 투찰률` 표시

업체 roster와 넓은 시장 탐색은 이 result를 몰래 재사용하지 않는다. 별도 질문과 별도 member set을 가진
독립 surface로 이동하며, 같은 페이지에 둘 경우에도 별도의 scope·기간·`n`을 상단에 반복 표시한다.

#### 6.4.2 선택 회차와 2등·내 투찰

기본 chart는 `관측 낙찰 투찰률` 하나만 주 measure로 사용한다. 참여 수는 별도 band이고, 내 실제
투찰과 재구성 2등은 사용자가 켠 경우의 sparse marker다. 점을 선택하면 같은 표 행을 강조하고 다음
inspector를 연다.

```text
2026-05-21 · 축산물 · 하한 90 · 참여 68
관측 낙찰 투찰률       90.023       source-observed
재구성 2등 투찰률      90.031       complete bid-list · formula v1
선택 사업자 실제 투찰  90.084       source-observed submission
사용자 저장 후보       90.050       app candidate revision C-4
[eaT 원문] [참가 목록과 계산 근거] [raw lineage]
```

`재구성 2등 투찰률`은 직접 관측 낙찰값과 같은 색·라벨로 표시하지 않는다. 참가 목록 completeness,
동가·무효 처리와 계산 버전을 확인할 수 없으면 숨기지 말고 `계산 불가`와 이유를 표시한다. 선택 사업자
submission이 source 범위에서 관측되지 않았으면 `미제출`로 단정하지 않고 `관측 불가`를 사용한다.

### 6.5 분포·후보 chart와 규칙 사실

V1 chart의 공통 X축에는 같은 measure contract의 과거 관측과 사용자 후보만 놓는다.

```text
과거 관측     · · · ·  [과거 관측의 중간 50%]  · ·
사용자 후보                 A        B
```

- chart 결과는 `measure_id`, 단위, scale, denominator 의미와 source precision을 표시한다.
- 후보의 measure contract가 다르면 chart에 놓지 않고 비교 불가 이유를 표시한다.
- 공식 규칙은 별도 fact panel에 둔다. source operand와 `rule_evaluator_version`을 포함해 규칙 좌표가
  distribution과 완전히 같은 measure임이 검증된 뒤에만 overlay할 수 있다.
- V1은 복수예가 조합 열거, 난수 시뮬레이션, 미관측 예정가격 산출과 값↔금액 변환을 하지 않는다.
- 규칙 판정에는 target `auction_revision_id`와 `rule_evaluator_version`을 함께 표시한다.
- 과거 관측은 slate 계열 점·rug·histogram이며 성공/실패 색을 쓰지 않는다.
- 저장된 후보는 blue marker와 A/B/C 문자로 구분한다.
- 규칙상 명백한 위반만 red warning을 사용한다.
- 다봉 판정이면 단일 중앙 band를 숨기고 histogram/rug와 설명을 유지한다.
- sample gate가 막으면 quantile과 대표 구간을 그리지 않는다.
- chart hover와 표 행 선택은 서로 highlight하지만 후보값을 바꾸지 않는다.
- V1은 과거 관측값을 후보로 복사하거나 후보를 분포에 snap하는 행동을 제공하지 않는다.
- 후보 위치는 `낮은 관측 17 · 같은 관측 1 · 높은 관측 10`처럼 방향성 없는 기술 문장으로 표시한다.
- 미저장 입력은 marker와 위치 개수를 표시하지 않는다. `후보 저장`이 새 `CandidateRevision`을 만든 뒤
  server `ReplayEvaluator`가 반환한 결과만 표시한다. 입력을 다시 편집하면 이전 결과를 숨기고
  `이전 저장 후보 기준 결과` history에서만 볼 수 있게 한다. UI가 key 입력마다 위치를 계산하거나
  candidate revision을 자동 생성하지 않는다.

### 6.6 비교집단 근거 표

차트 아래 표는 장식용 appendix가 아니라 분포의 구성원을 확인하는 기본 근거다.

| 열 | 내용 |
|---|---|
| 관측일 | 해당 source 결과가 관측된 시각 |
| 기관 | `Organization` 표시명과 유형 |
| 공고·차수 | 과거 `AuctionAttempt`와 revision |
| 비교 차원 | 품목군·금액대·방식 등 실제 적용값 |
| 관측 낙찰 투찰률 | source-observed `award_bid_rate` |
| 판정 | 포함 또는 제외 |
| 제외 사유 | versioned reason code의 사용자 문구 |
| 근거 | 원문, publication, raw lineage 진입 |

기본 화면에는 포함 행을 보여 주되 제외 수와 이유를 바로 볼 수 있어야 한다. `n`을 늘리려고 unknown을
추정하거나 exact와 expanded cohort를 같은 표본처럼 섞지 않는다.

표의 `표 안에서 찾기`는 현재 member를 검색·정렬할 뿐 chart·`n`·cohort를 바꾸지 않는다. V1에는
기간·기관·비교 조건을 바꾸는 UI가 없다. 후속에 추가하더라도 사전 등록 policy만 선택하며, 요청 결과는
기존 검증 `mart_build_id`를 참조하는 새 `analysis_result_id`다. 새 mart build는 dataplane이 완성·검증·
원자 발행할 때만 생성하고 사용자 UI 요청이 만들지 않는다.

## 7. 상태 계약과 화면 투영

사용자에게는 `다음 행동`을 간결하게 보여 주지만 다음 축을 별도 보존한다.

| 상태 축 | 예시 | 화면 표현 |
|---|---|---|
| attempt lifecycle | active/closed/canceled | 공고 header |
| revision relation | selected-is-current/new-revision-exists/decision-bound-to-old-revision | 정정 banner와 선택 revision |
| verified publication | available/unavailable/quarantined | 자료 품질 |
| current-fact freshness / historical-analysis freshness | 각 current/stale | 서로 다른 기준시각과 지연 원인 |
| incoming collection | idle/running/partial/failed | `새 자료 검증 중` 상태 |
| candidate revisions | 별도 append-only `app` 객체 | 후보 history |
| user decision | none/recorded/superseded/voided | 사업자 셀과 결정 영역 |
| decision content | bid(value)/no-bid(reason) | 최종 결정 내용 |
| NeaT confirmation projection | not-applicable/pending/confirmed/revoked | 사용자 증언과 actor/time |
| source submission observation | unobserved/unavailable/observed-submitted/observed-not-submitted | 읽기 전용 source 대조 |
| result | `AwardDecision`의 source-observed disposition과 관측 가능성 | 복기 화면 결과 |
| reconciliation | not-ready/matched/mismatch-open/mismatch-acknowledged/unverifiable | 불일치 queue |
| team assignment | unassigned/assigned | Team gate 이후 담당자 축 |
| team review | not-requested/in-review/approved/rejected | Team gate 이후 검토 축 |

목록의 `다음 행동`은 이 축에서 파생한 presentation 값이다. 예를 들어 `NeaT 확인 필요`가 보인다고
attempt lifecycle이나 publication/freshness 상태를 덮어쓰지 않는다. API와 DB의 canonical state로
역사용하지 않는다.

정정은 lifecycle 상태가 아니라 revision 사건이고, 마지막 verified publication은 stale이면서 새 수집
run은 partial일 수 있다. candidate draft도 recorded decision과 동시에 존재할 수 있다. 위 표의 정확한
enum과 event schema는 구현 계약에서 확정하며 서로 다른 축을 하나의 `status` column으로 합치지 않는다.

NeaT 확인은 boolean checkbox가 아니라 사용자가 확인한 정확한 값, 연결된 decision revision,
actor·occurred_at을 가진 append-only `app` event다. revoke도 이유와 시각을 가진 새 event이며 기존
확인을 덮어쓰지 않는다. 표의 confirmation state는 이 event의 read projection이다.

`observed-not-submitted`는 complete source scope에서 명시적으로 관측된 경우만 사용할 수 있다.
withdrawal·invalid는 낙찰 실패와 합치지 않고 해당 `BidSubmission.source_status`로 표시한다. 결과는
`pending/award_observed/no_award_observed/canceled/outcome_unknown` 같은 관측 disposition으로 모델링하며
정확한 source mapping은 domain 계약이 소유한다.

표시명은 탐색용이며 도크·분석·결정의 route/payload는 `workspace_id`, `supplier_party_id`,
`auction_attempt_id`, `auction_revision_id`의 decimal-string wire ID를 사용한다.

### 7.1 정정과 재입찰

- 정정은 같은 attempt의 새 revision이며 기존 decision snapshot을 보존하고 `재확인 필요`를 만든다.
- V1은 새 revision 존재와 다시 분석해야 하는 이유를 먼저 보여 주고 이전 decision을 수정하지 못하게
  한다. 필드 단위 영향 diff는 source contract가 검증된 후 후속 화면으로 추가한다.
- 재입찰은 관계가 연결된 새 `AuctionAttempt`와 새 사업자 셀이다.
- 과거 후보를 새 attempt로 복사하려면 사용자가 명시적으로 선택하고 새 evidence snapshot을 확인한다.

### 7.2 제출 불일치

`사용자 결정값`, `NeaT 입력 확인값`, `source-observed 제출값`을 세 행으로 나란히 보여 준다.
일치할 때도 합쳐 한 값으로 만들지 않는다. source가 값을 제공하지 않으면 `미제출`로 추정하지 않고
`관측 불가`를 사용한다.

NeaT 확인, 확인 취소, 열린 불일치 사유 기록, acknowledged/unverifiable 종료의 actor·reason 계약은
복기 capability를 구현하기 전에 별도 interaction spec으로 확정한다. 상태 이름만으로 임의 버튼을
만들지 않는다.

## 8. 특수 상태

| 상태 | 기본 화면 | 허용 행동 |
|---|---|---|
| 표본 0 | 비교 가능한 기록 없음, 규칙과 원자료만 표시 | 후보 저장 가능, 과거 위치 없음 |
| 표본 부족 | 개별 점과 사유, 정책이 허용한 통계만 표시 | 후보 저장 가능, 대표 구간 없음 |
| 여러 군집 | histogram/rug와 여러 군집 경고 | 단일 대표범위·평균 CTA 금지 |
| 현재 사실 stale | 판단 header에 blocking warning | 원문 확인, 갱신 요청; 빠른 결정 제한 |
| 과거 분석 stale | 마지막 검증 snapshot 유지 | 비교 가능하나 지연 상시 표시 |
| 부분수집 | 이전 verified snapshot 유지 | 부분 결과를 current로 선택 불가 |
| 후보 저장 후 replay 지연·실패 | 후보 revision은 저장됨, 위치 결과는 없음 | `다시 시도`; 이전 결과 자동 대체·후보 롤백 금지 |
| mapping unknown | cohort 확정 불가와 누락 차원 표시 | 넓은 시장 관측은 별도 탐색으로만 가능 |
| quarantine | 분석 발행 안 함 | 원본/격리 사유 확인 |
| new revision | 변경 알림과 선택 revision | 새 분석 확인 전 기존 decision 수정 금지 |
| canceled | 취소 원본과 시각 | 새 결정 금지, 기존 기록 열람 |

loading skeleton은 표·chart의 구조를 보존한다. `0`, `없음`, `unknown`, `아직 수집 중`을 같은 empty
state로 표현하지 않는다.

## 9. 시각 문법

### 9.1 계층과 밀도

- 페이지 바탕은 지면 회색, 카드·목록은 그 위의 흰 판이다. 판은 테두리 없이 바탕 차이로 구분하고 그림자는 떠 있는
  판(메뉴·시트·토스트)에만 둔다(#240).
- 카드 테두리를 반복하지 않고 section divider와 여백으로 그룹을 만든다.
- page-level 숫자 hero는 최대 1개이며 첫 분석 화면에는 두지 않는다.
- pill badge는 긴급 상태와 filter에만 사용하고 모든 셀을 badge로 채우지 않는다.
- 표 행 높이는 업무용 기본 44px, compact 36px를 제공한다.
- 표가 아닌 목록·격자도 같은 눈금을 쓴다. 한 줄짜리 행은 44px, 묶음 머리와 보조 줄은 36px, 두 줄을 담는 칸(달력)은
  48px이며 화면 계약(§10)이 그 화면의 값을 확정한다. 눈금 밖의 높이를 새로 만들지 않는다.
- 긴 공고명은 두 줄까지 보이고 hover/title만으로 핵심 정보를 숨기지 않는다.

### 9.2 semantic color

| 의미 | 색 역할 |
|---|---|
| source 관측 사실 | neutral/slate |
| 사용자 후보·직접 행동 | blue |
| 파생 분석·cohort | muted indigo/blue-gray |
| 주의·stale·부분 수집 | amber |
| 관측 결손(미상·미관측) | neutral — 색이 아니라 문구(`미상`·`?`)와 굵기 |
| 확정 규칙 위반·열린 불일치 | red |
| source 대조 일치·완결·낙찰 | blue(브랜드) |

브랜드 색은 토스식 파랑 하나이고 초록은 쓰지 않는다(2026-11-18 결정, #240). 의미색은 주의(amber)와 위험(red) 둘뿐이다.
낙찰과 패찰을 전체 chart의 blue/red로 칠하지 않는다. 과거 분포 안쪽을 green, 바깥을 red로 표시하면
추천 구간처럼 읽히므로 금지한다.

`unknown`은 두 종류다. 품목 미상·게시일 미관측·참가제한지역 미관측처럼 **정상 운영에서 흔한 관측 결손**과, 자료가
늦거나 모자란 **stale·부분 수집**이다. amber는 뒤쪽에만 쓴다 — 앞쪽까지 amber면 `/today` 목록이 경고판이 되고 정말
급한 것이 묻힌다(2026-09-16 회전, EAT-229). 결손은 `unknown`을 유효한 상태로 두는 AGENTS 3의 사실이지 사고가 아니다.

### 9.3 typography와 숫자

- 한국어 UI는 Pretendard 하나와 system fallback을 사용하고 숫자는 tabular numeral을 켠다.
- 글자 크기는 다섯 단이다 — 표 13px(표 머리·표 이름·표 숫자·보조·칩·작은 탭·링크), 본문 14px(본문·단추·메뉴·큰 탭·소제목), 칸 제목 17px,
  둘째 큰 숫자 24px, 답 숫자 32px(화면에 하나). 12px 이하와 16px은 쓰지 않고 굵기는 400~700이다(표 13px의 굵기는 머리·보조 400, 숫자 500,
  이름·칩 600). 값은 최종 부품판 치수표(2026-12-14, https://claude.ai/artifact/Q7SA2xfdaGSgvxAjdikZ2k)가 원천이다.
  토큰 이름은 구현 조각 T0이 `eatbid.css`에 들인다(새 `text-table` 13·`text-heading` 17). T0 전 코드와 아직 다시 짓지 않은 화면은
  옛 네 단(라벨 14·본문 17·제목 24·값 32)을 쓰고, 마지막 옛 화면을 다시 지을 때 17px 본문(`text-body`)을 걷는다. 첫 방문 랜딩(#478)만 그 위에 제목 두 단 — 40px(`text-headline`)·52px(`text-display`) —
  을 더 쓴다. 처음 오는 사람에게 한 문장을 크게 읽히는 자리이고, 업무 화면은 네 단에서 멈춘다.
  홈·결과·공고 상세 재설계(PDR-0035, 시안 `1797778559-692d`)는 네 단을 더 쓴다 — 단추·고르기·펼침 줄 15px(`text-control`), 날짜 머리·빈 상태
  제목 16px(`text-subhead`), 판 제목 20/28(`text-section`), 숫자 카드 숫자 36px(`text-stat`, 이름이 서는 칸은 22px `text-stat-name`). 이
  단은 다시 지은 세 화면의 부품만 쓰고 옛 화면은 위 단을 그대로 쓴다(#1177).
- 재설계 세 화면의 뜻 색은 넷이다(2026-12-23 사장님 확정) — 청록 = eatbid, 호박 = 실제 낙찰, 파랑 = 내 사업장과 누르는 것, 회색 = 다른 업체.
  토큰과 부품 이름이 이 뜻을 쓴다(`--eb-eatbid`·`text-eatbid`, 숫자 카드 `stat-tint-eatbid·won·mine·others`, `StatItem.meaning`). 파랑은
  주 색(`--eb-brand`)이 맡는다. 옛 화면의 eatbid 값 파랑(`AnswerNumber` `tone='eatbid'`)은 그 화면을 다시 지을 때 청록으로 옮긴다(#1177).
- 비율의 소수 자릿수는 source precision과 measure contract가 정하며 화면마다 임의 반올림하지 않는다.
- 금액은 원 단위와 천 단위 구분을 기본으로 하고 복사값의 정밀도를 별도 보존한다.
- label보다 값만 크게 키우지 않고 단위·기준·시점을 같은 reading group에 둔다.
- 숫자 표기: %는 소수 셋(`90.111%`), %p는 부호를 붙이고 빼기는 U+2212(`−0.190%p`), 원은 정확히 세 자리 쉼표, 만 원 줄임은 조건 범위 글에만.
  기초금액 대비 값의 %는 eaT의 투찰률과 확장 패널처럼 소수 셋째 자리에서 버린다(`88.5859` → `88.585%`). 화면이 두 값을 견줘 적는 %p는 적힌 두
  숫자를 뺀 값이다. 정렬, 승패 판정, 그림의 자리는 끝자리까지 있는 값으로 정한다(#1603).
  기초금액 대비 값이 아닌 비율(참여 비율·낙찰 비율·하한 위 비율)은 정수 %이고 10% 아래만 소수 하나(`45%`·`1.6%`) — 값의 %와 뜻이 달라서 꼴도 다르게 둔다(핵심 화면 결정 12-14, AGENTS 15). 참여 업체 수는 가운데 값 하나만 `보통 참여 N곳`으로 쓴다.
  남은 시간은 `N일 N시간 남음`·`N시간 N분 남음`·`N분 남음`, 30분 안이면 호박색.

**부품판 치수(2026-12-14, T0·K0가 코드에 들임).** 표 줄 40·머리 36(두 줄 목록 52, 묶음 머리 44), 칸 안쪽 8·첫 칸 12, hover 면 양 끝 반경 8,
조건 단추·칩 28·반경 7, 위 메뉴·큰 탭·보통 단추 36·반경 9, 큰 단추 48·반경 10, 표지 20·반경 5, 판 반경 12·요약 상자 16, 판 사이·화면 끝 12.
줄 앞 모양 일곱(값 나옴·eaT에 들어감·계산 전·값 없음·내 사업장 낙찰·하한 위·하한미달)은 내 사업장 상태에만 쓰고 파랑을 쓰지 않는다.
조건 판 숫자의 뜻은 판 꼴이 정한다(PDR-0032 결정 13). 글자 색의 빨강(#c8202d)·호박(#8a5300)은 대비 4.5:1을 넘는 지금 테마 값을 쓰고, 부품판의 밝은 빨강(#de2b39)은 그림 선·모양에만 쓴다.
시도 지도 단계는 파랑 한 색의 밝기 다섯(#cfe2fd·#94c0f8·#5a9bf2·#2a74e6·#1450b8, 값 낮음 → 높음)이고 0건·표본 없음만 눌림 회색이다(2026-12-14 사장님 "지도는 파란색으로"). 파랑을 eatbid 값과 누르는 것에만 쓰는 규칙의 예외이며, 지도 칸은 범례에 값 범위를 적는다.
차트의 '내 점'(내 사업장이 넣은 값)은 하한 위면 파랑, 하한미달이면 빨강으로 꽉 채운 점이고, 차트 하나에 파랑은 하한 위 내 점뿐이다 — 다른 점·막대·선은 회색이다(2026-12-16 사장님 "차트에서 '내 점'만 파랑", #994). 파랑 규칙의 두 번째 예외다.
부품판 원본(`kit/final`)의 빨강 글자·호박·회색 지도 단계는 이 문단으로 고친다 — 핵심 화면 아홉의 사본 `core9/kit.css`가 고친 값의 원천이다.

### 9.4 화면 토대 — 토큰·부품·검사(#240)

값의 원천은 `apps/web/src/styles/themes/eatbid.css` 하나다. 시안도 이 파일의 표(토큰 정본)에서만 베낀다. 화면은 토큰 이름과
아래 공용 부품을 쓰고 손으로 값을 고르지 않는다.

| 토대 | 쓰는 것 | 지키는 검사 |
|---|---|---|
| 색·면 | `bg-primary`·`text-brand-strong`·`bg-brand-weak`, 글자 `text-ink-1/2/3`(셋 다 판·지면·눌림 회색 위 4.5:1 이상, 더 흐린 회색은 선에만), 틴트 회색 바탕·선·눌림(PDR-0035), 표면 세 단계 — 바탕 `bg-surface` · 판 `bg-card`+`shadow-panel`(1px 틴트 선과 옅은 그림자) · 띄운 판 `shadow-float`, 올리면 1px 뜨는 판 `lift`, 큰 그라데이션 면에만 그레인 `var(--eb-grain)`, 의미색 `text-caution`·`text-danger` | 초록 클래스 금지, 토큰 파일 밖 색 글자값 금지, 테마 파일 하나, 글자 대비 시험(`text-contrast.test.ts`) |
| 반경 | `rounded-chip`(8)·`rounded-control`(12)·`rounded-panel`(16) | — |
| 글자 | Pretendard 가변 글꼴 하나(저장소 `styles/fonts`, next/font로 내보냄), `text-label`·`text-body`·`text-title`·`text-value`, 랜딩만 `text-headline`·`text-display`, 재설계 세 화면은 `text-control`·`text-subhead`·`text-section`·`text-stat`·`text-stat-name`(§9.3). 새 단은 `shared/lib/cn.ts`의 충돌 해소에도 알린다 | `text-[Npx]` 금지 |
| 단추·입력 | `Button`(기본 48px·17px·bold, `sm` 40px·14px), `Input`(48px·17px) | — |
| 누름 | `pressable` — 0.96배·70ms, OS 움직임 줄이기 설정과 상관없이 같음(#863). PDR-0035 시안의 판 누름 0.98은 이 값으로 통일한다(#1171) | 화면의 손수 press 변형 금지, 움직임 줄이기 분기(`prefers-reduced-motion`·`motion-safe:`·`motion-reduce:`) 금지(`reduced-motion-branch`) |
| 화면 틀 | `PageFrame width`(`narrow` 672·`flow` 1360·`panels` 틀 전부, 기본값 없음, `flow`의 `streams`)·`PageHeader` — 틀은 셸 칸 전부, 꼴 문법(§4)대로 흐름은 가운데·줄기, 판은 꽉 채움, 곁 칸 폭은 바닥글이 뺀다(위 머리는 모든 화면 한 폭). 뼈대(loading)도 같은 틀 | `mx-auto`+`max-w-` 틀 금지, 임의 폭 금지, 화면 틀 파일(page·layout·`*-frame`)의 손 폭 금지(`frame-hand-width`) |
| 이동 | 메뉴를 누르면 그 화면의 틀과 뼈대(loading)가 바로 선다. 링크 옆 도는 표시는 두지 않는다(#366) — 틀은 미리 받아 한 시간 쓴다(`staleTimes.static`) | — |
| 알림 | 누른 자리의 결과는 그 자리가 말하고, 사라지는 결과만 `notifyFailure`(공식 Toast, 실패는 알림 `alert`로 읽히고 4초 머묾, 닫기 단추 없음). 토스트는 창 아래 가운데에 뜬다 — 위 머리·보조 패널·운영 왼쪽 메뉴를 덮지 않는 자리(#569). 루트 layout의 자리(`Toaster`)도 `notify`가 내보낸다(#881) | 공식 Toast(`@/shared/ui/toast`·`@base-ui/react/toast`·`@base-ui/react` 루트)·관리자(`@/shared/ui/toast-manager`)와 `sonner` import는 `shared/ui/notify.ts`·`toast.tsx`·`toast-manager.ts`뿐(`toast-owner`) |
| 폼 | `@/shared/ui/form`의 `useAppForm`(TanStack Form, ADR 0023) — `form.FormFrame`·`form.SubmitButton`, 칸은 `field.TextField`·`field.TextareaField`(shadcn Field가 이름표·설명·오류·`aria-describedby`·`aria-invalid`를 잇는다). 검증은 계약 Zod를 쓰는 순수 판정 함수를 `validators.onSubmit`에 연결 | 날 `<form>`과 `@tanstack/react-form` import는 `shared/ui/form.tsx`뿐(`form-owner`, #868) |
| 빈 상태·읽기 실패 | `EmptyState`·`ReadFailure` — 공식 `Empty` 조각 위에 선 판 안 한 덩이(그림 없이 왼쪽 정렬, 그림은 전체 화면 `StatePage`만), 구역·화면 두 크기, "다시 시도" 뒤 초점(#880). 재설계 세 화면은 `art`(결과·상세는 선 아이콘, 홈은 3D 그림)를 주어 가운데 덩이로 쓰고, 대기 상태는 `tone='waiting'`(점선)이다(#1177) | — |
| 숫자 카드 | `shared/ui/stat-cards`의 `StatCards` — 홈 머리 `layout='joined'`(흰 카드 한 장·세로 구분선·칸들이 줄을 함께 써 숫자 기준선이 한 줄), 공고 상세 `layout='tiles'`(뜻 색조 카드 `meaning`, 이름표는 위·숫자와 보조 글은 바닥에 붙어 이름표가 두 줄이어도 기준선이 맞음). 3D 그림(`figure`)은 고를 수 있고, 칸 높이는 놓는 자리가 `cellClassName`으로 정한다(부품 안에 136·150을 두지 않음). 숫자는 `FlowNumber`, 사업장별 숫자는 어두운 팁과 손잡이 안 숨은 글, 갈 곳이 있는 칸만 `pressable`. 읽는 중·실패는 같은 칸을 깔아 높이가 같다(PDR-0035 결정 2, #1177) | 청록은 초록 금지를 지키는 색상각 176(색조)·177(글자) |
| 칩 펼침 | `shared/ui/chip-select`의 `ChipSelect` — 지금 값을 보이는 칩(40·반경 10, 기본값에서 바뀌면 주 색)과 펼침 한 꼴(`shared/ui/pick-panel`: 제목 줄·끝 동그라미 체크·`초기화 · 적용`). 하나 고르기는 누르면 바로 적용·닫힘, 여러 개 고르기는 `적용`·바깥 누름으로 반영하고 Esc로 버린다. 공고 상세 사업장 고르기도 같은 조각을 쓴다(#1177) | 펼침 폭은 긴 이름만큼 늘어난다(1366에서 이름 잘림 없음, `e2e/parts-preview-fit.spec.ts`) |
| 판 머리·날짜 머리 | `shared/ui/panel-heading`(판 제목 20/28·보조 글·`전체 ›`), `shared/ui/day-heading`(날짜 16/700·건수, 목록 위에 따라붙음, 뼈대 같은 높이) | — |
| 사업장 고르기 | `entities/business-picker`의 `MultiBusinessPicker` — shadcn Popover + Command, 찾기 칸·체크 목록, 세 화면 모두 펼침 한 꼴(제목 줄·끝 동그라미 체크·`초기화 · 적용`, `shared/ui/pick-panel`). 홈·결과(`mode='account'`)는 맨 위 `전체 사업장` 줄. 공고 상세는 이 부품을 쓰지 않고 맨 위 칸의 사업장 칸을 눌러 고르며(#1547), `mode='auction'`은 부품 견본에만 남아 있다. 고른 값은 주소 `biz`(사업장 숫자 id를 고른 차례로 쉼표로 이음, `shared/lib/business-ids-search`)에 남긴다(PDR-0035 결정 2, PDR-0036 결정 3) | 1곳 계정은 그리지 않음 |
| 툴팁 | `shared/ui/tooltip`의 기본 꼴이 재설계 어두운 말풍선 하나다(화살표 없음). 아직 다시 짓지 않은 화면은 흰 `kit` 꼴 | — |
| 숫자 표기 | `shared/lib/number-format.ts`의 `groupDigits`·`formatCount`·`formatWon`·`formatPercent`, 바뀌는 숫자는 `shared/ui/flow-number` 하나 — 글 속 숫자는 `FlowText`, 값 하나는 `FlowNumber`(고정 폭·큰 숫자 자간 `tracking-number`). 숫자와 단위를 나누는 일은 `flowRuns`가 한다. 기본은 숫자가 통째로 한 칸 밀리는 `step`이고, 칸과 판의 주인공 숫자만 자리마다 구르는 `roll='digits'`다. 처음 보일 때도 한 바퀴 구르는 `arrive`는 칸의 큰 숫자에만 준다. 서버가 숫자 띠까지 함께 그리고 CSS만으로 돌아, 화면 코드가 늦게 붙어도 숫자가 보이는 첫 프레임부터 구른다. 화면에 처음 들어올 때 한 번만 구르고, 뒤로 가기로 돌아오거나 칸을 닫을 때는 구르지 않는다. 브라우저가 뒤늦게 받은 숫자는 그 숫자가 처음 서는 때에 구르고, 칸을 한 번이라도 여닫은 뒤에는 구르지 않는다. 못 읽은 건수의 `–`처럼 숫자가 하나도 없는 글과 숫자 사이는 이어질 값이 없어 굴리지 않고 그대로 바꾼다. 이 첫 굴림을 끄는 자리는 `shared/ui/entry-roll.ts` 한 줄이다. 자리는 늘 새 값의 보통 글자가 정해 옆과 아래가 밀리지 않고, 읽기 도구는 구르는 동안에도 최종 값만 읽는다(#1289) | `toLocaleString`·`Intl.NumberFormat` 직접 호출 금지, `@number-flow/react`는 `flow-number.tsx`만(`library-owner`) |
| 움직임 | `shared/ui/motion`의 `MotionProvider`(`LazyMotion`+`m`, 기능 묶음 `animation`·`layout`은 첫 그림 뒤에 받음)·`m`·`AnimatePresence`. provider는 홈·결과·상세 layout이 올리고 셸·루트에는 올리지 않는다(ADR 0129 결정 5). 자라는 막대는 `shared/ui/grow-bar`(`RowFill`·`ColumnBar`), 고른 것의 표시가 미끄러지는 것은 `shared/ui/picked-mark`(`PickedMark`·`useMarkTrail`), 보는 동안 순위가 바뀐 줄이 자리를 옮기고 바뀐 이름이 서서히 서는 것은 `shared/ui/moving-rows`(`MovingRows`·`ChangedText` — 새 줄이 덮을 때까지 앞 줄을 깔아 두어 빈 줄이 보이지 않는다), 보는 동안 맨 위에 새것이 붙는 목록은 `shared/ui/arriving-list`(`ArrivingList` — 여럿이 붙어도 목록 전체를 한 번만 민다)다. 시간과 곡선은 `styles/tokens/motion.css`·`shared/lib/time-policy.ts`에서 고르고 한 동작은 0.2~0.5초다. 순위 판에서 달을 바꿀 때 줄이 자리를 옮기는 것만 0.62초다. 자리를 옮기고 크기를 바꾸는 움직임은 transform·opacity로만 하고, 시계 고리가 차는 것(`stroke-dashoffset`)과 색이 바뀌는 것처럼 자리를 건드리지 않고 다시 칠하기만 하는 것은 써도 된다. 켜 둔 화면에서는 자료나 시각이 바뀐 자리만 움직이고, 바뀐 것이 없으면 시계 말고는 멈춰 있다. 초를 세는 시계도 초는 굴리지 않고 글자만 바꾼다. 되풀이되는 움직임을 넣으려면 `움직임 멈춤` 단추부터 다시 정한다(PDR-0038). 창이 가려진 동안 바뀐 것은 돌아왔을 때 한 번만 움직인다. 칸은 마우스를 올리면 살짝 떠오르고 누르면 살짝 눌리며, 저절로 움직이거나 칸·줄이 차례로 떠오르는 장식은 넣지 않는다(#1289) | `motion`은 `motion.tsx`와 기능 묶음 파일만(`library-owner`), 움직임 줄이기 분기 금지(NumberFlow는 `respectMotionPreference={false}`가 있어야 통과, `reduced-motion-branch`). 켠 기기에서도 도는지는 `e2e/home-motion.spec.ts`·`home-live.spec.ts`·`home-live-unread.spec.ts`·`home-national-motion.spec.ts`가 본다. 셸 CSS의 `:has()` 안에 `[style*=…]`를 쓰지 않는다 — 움직이는 동안 프레임마다 문서 전체를 다시 셈한다. 보이는 화면은 `data-shown`으로 가리고, 숨은 화면의 것은 셸 본문 자리(`shell/layout/workspace-page.tsx`)가 끈다 |
| 이름 뒤 조사 | `shared/lib/josa.ts`의 `withJosa`·`pickJosa`(es-hangul) | 받침 손 판별 금지, `es-hangul`은 `josa.ts`만(`library-owner`) |
| 아이콘 | `@/shared/ui/icons` registry 하나(tabler, 시안과 모양이 다른 그림만 Lucide 경로). 선 굵기 1.75는 `globals.css`의 `.tabler-icon` 한 줄. 3D 그림(Fluent)은 홈·상세 숫자 카드와 홈 빈 상태에만(`FIGURE_ART_FILES`) | `lucide-react` 금지(`library-owner`) |
| 스크롤 막대 | 화면과 판 안이 한 가지 8px, 문서는 막대 자리를 늘 비움(`scrollbar-gutter: stable`) | — |
| 화면 글 | `docs/product/ui-words.md` | `pnpm copy:lint` — 금지 말 사전, 질문형 문구 금지(사장님이 묻는 말의 자리인 펼침 머리 `<summary>`·정의 목록 머리 `<dt>` 안은 제외, #1099), 내부어(`셈 밖`·`못담`, `copy-internal-word`)·건수 단위 `줄`(`copy-count-unit`) 금지(#1166) |
| 부품 | 모두 shadcn(`apps/web/src/shared/ui`) | 화면의 native `<select>`·`role=radio·tab·option·menuitem…`를 단 손 부품(`hand-made-control`), native `<button>`(`hand-made-button`, 전역 css가 실리지 않는 `global-error.tsx`만 제외, #1233), Base UI·Radix·cmdk 직접 import(`control-primitive-import`), 스스로 화살표를 그리는 트리거 안 두 번째 화살표(`trigger-extra-arrow`) 금지(#1166) |
| 누를 것의 상태 | 누를 것(`button`·`a`·`role=radio·tab·option·menuitem…`·`data-slot=*-trigger`)은 손 모양 커서, hover와 키보드 초점(`:focus-visible`)에서 모양이 바뀐다 | `test:e2e:guards`의 `screen-guards-pointer` — 프로덕션 build에서 화면마다 꼴별로 계산된 스타일을 잰다(#1166) |
| 흔들림 | 화면을 옮겨 가는 동안 위 머리 안쪽 x·폭(모든 화면 한 폭, #1171)과 머리띠(틀 첫 칸) x와 보이는 폭이 그대로, CLS 0 | `header-stability`(foundation)이 위 머리 안쪽 x·폭을 프레임마다, `screen-guards-stability` — 1366·2560에서 위 메뉴 넷을 돈다(#1166) |
| 누를 때 멈춤 | 한 번 누를 때 100ms 넘는 long task 없음 | `screen-guards-interaction` — 사업장 10곳·긴 목록에서 넣을 공고 `전체 N곳`을 연다(#1166) |
| 첫 접속 | 캐시 빈 첫 접속의 본문 완료(HTML·뼈대 걷힘·마지막 `/api` 응답·LCP 가운데 늦은 것) | `test:e2e:first-visit` — 합성 운영 규모 DB·갓 띄운 서버, 예산은 `apps/web/e2e/support/first-visit-budgets.ts`(#1166) |

옛 화면의 위반은 ADR 0075처럼 줄어들기만 하는 목록(`tools/architecture/web-boundaries/folder-baseline.json`,
`tools/architecture/web-copy/baseline.json`, 브라우저 검사는 `apps/web/e2e/support/screen-guard-baseline.json`)에 있고 그 화면을 지울 때
함께 사라진다. 브라우저 검사 목록이 늘면 architecture gate의 `screen-guard-baseline`이, 고쳐서 사라진 열쇠는 e2e가 실패로 알린다.

### 9.5 chart interaction

- 모든 chart에 keyboard focus, tooltip과 표 대체가 있다.
- hover만으로 필수 정보를 제공하지 않는다.
- V1 chart는 view-only이며 zoom/filter가 cohort와 `n`을 바꾸지 않는다. 후속 policy 선택이 추가되면 기존
  검증 build를 참조하는 새 analysis result로 구분한다.
- 예외는 둘이다. 크게 보기 띠의 기간 단추는 `n`을 바꾼다. 화면의 기간 고르기와 같은 주소 값이라 서버가 다시 세고, 바뀐 건수는
  범례에 적는다(사장님 결정 ①, #998). 또 학교 지난 공고 크게 보기 판의 `전국 낙찰` 층(배경 옅은 점)은 품목·참가제한지역 거름이
  그 층의 `n`만 바꾼다 — 서버가 다시 세고 범례 `전국 낙찰` 값과 거름 판 아래 줄에 적으며, 학교 점·학교 범례·답 숫자는 바꾸지 않는다.
  거름은 판 안에서만 살아 판을 닫으면 사라지고, 화면 안 그림의 `전국 낙찰`은 늘 거름 없는 전국(같은 기간)이다(#1044).
- 가로 확대는 보이는 범위만 좁히고 `n`을 바꾸지 않는다. 확대하면 학교 점의 세로 위 끝과 범례 건수만 보이는 기간 안에서 다시 세고,
  가운데 값은 다시 세지 않고 전체 기간 값을 그대로 둔다. 확대 중 `전국 낙찰` 건수는 보이는 기간으로 셀 수 없어 `–`다.
- 품목별 달 가운데 선은 서버가 센 달 가운데(`monthly`)만 그린다. 화면은 달을 빼거나 앞뒤 달로 메우지 않고, 건수가 적은 달은 속 빈 점으로
  약하게 그린다. 범례 값은 짚은 공고가 열린 달의 그 품목 가운데이고 짚지 않았으면 `–`다.
- UI가 임의 binning, percentile, fallback 또는 active build 선택을 하지 않는다.

### 9.6 차트 조작부 — 띠·범례·단추(사장님 결정 2026-12-16, #998)

트레이딩 차트(TradingView·토스증권·업비트·Investing.com, 1920 폭 실측)를 쓰는 사람에게 익숙한 자리·순서·꼴을 옮긴다. 옮기는 것은
원리이고 생김새가 아니다. 부품은 `shared/ui/plot`의 `PlotBand`·`PlotSegmented`·`PlotLegend`이고 조건 단추는 `ConditionPanel tone='neutral'`이다.

- **자리.** 조작은 판 제목·답 숫자와 그림 사이의 **띠 한 줄**에 모은다. 그림 아래·옆으로 흩지 않는다. 띠는 왼쪽 무리(무엇을 보나:
  보기 → 기간 → 조건)이고 갈래 사이에는 세로 금을 둔다. 오른쪽 끝은 판 다루기 자리이며 좁은 판의 `⋯` 더보기와 `크게 보기` 아이콘이 선다.
  보기 탭이 없는 그림(산점도)은 띠를 두지 않는다.
- **범례는 그림 바로 위 가로 한 줄.** 트레이딩 차트처럼 계열을 가로로 잇는다(`● 낙찰 값 16건  ● 내 값 7건  - - 낙찰 값 가운데 +0.040%p`).
  범례 칸 높이는 한 줄(24, 누름 목표 WCAG 2.2)이고, 칸 폭이 모자라면 두 줄(24 + 틈 4 + 24)까지 꺾는다. 높이는 글이 아니라 **칸 폭 질의(`@container`)**가
  처음부터 정한다 — 그림마다 범례 글이 가장 길 때 한 줄에 드는 폭 단계를 고르고, 그보다 좁으면 두 줄 높이를 차지한다. 그래서 자료·짚기·
  켜고 끄기·보기 바꾸기로 글 폭이 달라져도 그림 위치가 변하지 않는다. JS로 폭을 재지 않으며, 375~7680에서 범례 글이 칸 높이를 넘지
  않는지는 layout-grammar 시험이 짚지 않은 상태와 짚은 상태 둘 다로 본다. 세로축 이름(`낙찰 공고 수`·`이 값 이상 낙찰 비율`)은 범례 칸
  오른쪽 끝에 두고 따로 줄을 쓰지 않는다. 계열 줄과는 세로 금으로 갈라 값의 단위처럼 읽히지 않게 하고, 낭독기는 `세로축`을 앞에 붙여 듣는다. 범례 줄 하나는 표지 + 이름 + 지금 값이고, 이름은 회색, 값은 진한 글자다. 이름은 계열 이름(`낙찰 값`·`내 값`·`낙찰 값 가운데`)으로 짧게 두고 업체 이름은
  팁에 둔다. 범례 묶음 이름은 그림마다 다르게 둔다(`낙찰 값 분포 범례`·`누적 곡선 범례`처럼).
- **짚은 값은 범례로.** 마우스나 방향키로 짚으면 범례 숫자가 그 자리 값으로 바뀌고, 떼면 기본 값(건수·가운데 값)으로 돌아온다.
  기본 값이 이미 답이고 짚은 값은 덧붙임이라 hover만으로 필수 정보를 주지 않는다(§9.5). UI가 새 요약 값(차이의 가운데 같은)을 만들어
  범례에 두지 않는다 — 짚은 공고 하나의 값만 보이고, 짚지 않았으면 `–`다. 떠 있는 팁은 범례가 못 담는 것(날짜·업체·공고 사실)만 담고,
  범례 아래 그림 칸 안에 띄우며 짚은 점을 가리지 않게 점 위나 아래로 비킨다.
- **분절 단추**는 2~5개 중 하나를 고르는 것(보기·기간)이다. 높이 28·반경 7, 고른 것은 눌림 회색 면 + 굵게, 파랑을 쓰지 않는다.
  낭독기에는 하나를 고르는 라디오 묶음(`radiogroup`·`radio`)으로 읽힌다.
- **조건 단추**는 단추 글에 지금 값(`1년 · 하한율 90%`)을 쓰는 드롭다운 하나이고 **회색**이다 — 걸린 조건이라도 파랑으로 칠하지 않는다.
  차트 판 하나(띠 포함)에 파랑은 하한 위 내 점뿐이다(§9.3, #994). §9.2의 "누르는 것은 blue"보다 이 규칙이 앞선다.
  다만 단추를 눌러 뜨는 조작 판(조건 판·`⋯` 더보기 판) 안의 고름 표시는 그림이 아니라 누르는 것이라 §9.2를 따라 파랑을 쓴다(총괄 결정 12-16).
- **켜고 끄기.** 켜고 끄는 계열이 셋 이하면 범례 줄 자체가 켜고 끄는 단추다(줄 끝 눈 아이콘, 끄면 흐려짐). 단추 이름은 계열 이름뿐이고
  짚을 때마다 바뀌는 값은 이름에 넣지 않는다. 넷 이상이면 띠의 겹쳐 보기 목록으로 옮긴다.
- **초점.** 그림 틀과 띠·범례 단추의 초점 테두리는 검정(`ink-1`) 2px다. 그림 안에 파랑 테두리를 두지 않는다.
- **글.** 띠·범례에 조작 안내·조언 문장을 두지 않는다. 조작 이름은 아이콘 단추의 툴팁과 낭독기 이름에만 둔다.
- **좁은 판.** 띠 폭이 448(`@md`) 아래면(375 화면) 띠에는 보기와 기간만 남기고 나머지(조건 등)는 오른쪽 끝 `⋯` 더보기 판 안으로 접는다.
  보기가 셋 이상이면 분절 단추 대신 드롭다운 하나로 바꾼다. 접고 펴기는 띠의 폭 질의(`@container`)가 정하고 JS로 폭을 재지 않는다.
  범례는 그림 바로 위 그대로이고 두 줄까지 꺾인다.
- **크게 보기.** 화면 안 그림 띠의 오른쪽 끝 `크게 보기` 아이콘이 화면을 꽉 채운 판(설계 01 §1.4 ④)을 연다. 판 안 띠는 같은 순서
  (보기 → 기간 → 조건)이고 오른쪽 끝 같은 자리에 `작게 보기`(Esc) 아이콘이 서서 닫는다. 판 안 그림에도 화면과 같은 범례를 두며, 기간
  분절(지난 12달·6달)은 판 안 띠에만 둔다 — 바꾸면 화면의 기간도 바뀌고 바뀐 건수는 범례에 적힌다(§9.5 예외). 가로 확대는 판에서만
  한다.
  - 길은 넷이다: 그림을 옆으로 끈다. 판 안 그림 위에서 그냥 휠을 굴린다 — 판이 화면을 덮어 페이지를 내릴 일이 없다(화면 안 작은 그림은
    휠로 확대하지 않고 페이지 스크롤이 이긴다). 그림에 초점이 있을 때 `+`·`-`로 넓히고 좁히며 Shift+←/→로 옮긴다(그냥 방향키는 막대·점
    짚기 그대로). 띠 오른쪽 끝 `작게 보기` 앞의 아이콘 단추 `−`(축소)·`+`(확대)·`전체 보기`를 누른다 — 휠·단축키를 모르는 분의 길이다.
  - 마우스 Ctrl+휠은 가로채지 않는다. 브라우저 글자 키우기(WCAG 1.4.4)의 몫이다. 트랙패드 핀치는 브라우저가 같은 Ctrl+휠로 보내므로 px
    단위의 50 아래 소수 값일 때만 핀치로 보고 받는다. 애매하면 브라우저에 돌려준다.
  - 띠에 조작 안내 문장을 두지 않는다. 그림 칸 커서(옆으로 끄는 꼴, 범례 단추는 누르는 꼴)와 띠 단추의 툴팁·낭독기 이름, 판 아래 범위
    줄로 알린다. 범위 줄은 기준을 드러낸다(`하한선보다 +0.05 ~ +0.30%p`). 확대 중이면 앞에 `확대 중`이 붙고, 끄는 동안 범례는 기본 값에
    머문다. 학교 지난 공고 판은 범례 건수를 보이는 기간 안에서 다시 센다.
  - 학교 지난 공고 판은 띠 조건 자리에 `전국 낙찰` 거름 단추(회색, 거름이 없으면 `전국 낙찰: 전체`)를 더 둔다. 판의 `전국 낙찰` 옅은 점은 기본
    켬이고 화면 안 그림은 기본 끔이다. 두 그림은 주소 값을 나눠 쓰지 않는다(판 안 끔·거름은 닫으면 지운다). 고른 품목이 있으면 범례 아래에
    품목 범례 한 줄을 더 두는데, 그 칸 높이는 품목이 없어도 가장 많은 줄 수로 처음부터 잡아 고를 때 그림이 밀리지 않는다. 품목 선은 셋까지
    그린다(회색 명도·점선 꼴로 가를 수 있는 수). 학교 가운데 점선이 늘 가장 진한 선이다.
  - Esc 한 번은 한 가지 일만 한다: 짚은 막대·점이 있으면 짚기를 풀고, 다음이 확대를 풀며(낭독기에 `확대를 풀었어요`), 그다음이 판을
    닫는다. 확대 중에는 `작게 보기` 툴팁에 Esc를 적지 않는다.
  - 열림은 주소(`big=1`)에 실어 링크로 나누고 뒤로 가기로 닫는다. 단추로 열면 주소 칸을 하나 쌓고, 닫을 때는 늘 그 칸을 뒤로 가기로
    지운 뒤 판 안에서 바꾼 보기·기간·조건을 바꿔 끼워 다시 쓴다 — 판 안 선택은 화면에 남고, 닫은 뒤 뒤로 가기 한 번이면 앞 화면이다.
    닫으면 초점은 `크게 보기` 아이콘으로, 판 안에서 조건을 바꿔 그림째 사라지면 판 제목(없으면 본문)으로 간다.
- **넓은 판.** 내 지역 분포 막대·누적 곡선은 폭 대 높이 2:1을 따라 커지되 정한 최소 높이 아래로 줄지 않고 480을 넘지 않는다. 높이는 CSS(`aspect-ratio`)가
  첫 칠부터 정해 그림을 받은 뒤에 흔들리지 않는다.

## 10. 화면별 확장 계약

### 10.1 결과 복기

한 공고·사업자에 대해 다음 다섯 줄을 시간순으로 정렬한다.

```text
결정 snapshot → NeaT 사용자 확인 → source 제출 관측 → 결과 → reconciliation
```

주 화면은 값 차이와 미완결 이유이며, 과거 분석을 최신 값으로 다시 계산해 당시 근거를 바꾸지 않는다.

### 10.2 성과

낙찰 건수를 제품 성공 점수로 단독 hero 처리하지 않는다. 대상 공고, decision coverage, NeaT 확인,
source 대조, 불일치 처리와 실제 결과를 함께 보여 준다. strategy leaderboard는 사전등록·OOS 계약 전에는
노출하지 않는다.

성과 집계는 source-observed current result, app decision revision, mart build를 각각 표시·filter하며,
정정 전 snapshot과 최신 source outcome을 하나의 `성공률`로 덮어쓰지 않는다.

### 10.3 Team·Enterprise

Team gate 이후에도 `BidWorkItem` grain은 바뀌지 않는다. 담당자·검토·승인 상태는 별도 team-flow 축과
감사 log로 추가한다. 대량 작업은 keyboard navigation, saved view, assignment queue, exception review를
우선하고 승인 badge와 조직도를 먼저 만들지 않는다.

### 10.4 오늘 `/today`

> 2026-12-14 PDR-0032로 이 화면은 결과 `/results`(`내 공고 | 내 지역 다른 공고`)가 대체한다. 구현 조각 R2가 `/results`를 지으면 이 절을 결과 절로 다시 쓴다.

열린 공고를 **마감 임박 순**으로 한 줄씩 보이고, eaT가 주지 않는 값(지난번·보통·참여)을 옆에 세우는 화면이다.
투찰은 언제나 eaT에서 일어나므로 이 화면의 값어치는 "무엇을 열어 볼지"를 고르게 하는 데 있고, 화면이 값을 추천하지
않는다(AGENTS 8). 시안은 `F:\eatbid-local\design\canvas\U9-List.dc.html`(2026-09-16 회전 U1~U10의 마지막)이며
이 절이 시안보다 우선한다 — 시안이 이 절과 어긋나면 시안을 고친다. 목록의 grain·열을 처음 정한 근거는
[`2026-09-16 오늘 화면 CSR 목록 설계`](../superpowers/specs/2026-09-16-today-screen-csr-list-design.md)이고 이 절은 그 뒤의
결정(하한율은 열이 아니라 요약, 순번 열, EAT-241)까지 반영한 현재 계약이다 — 둘이 다르면 이 절이 맞다.

**grain과 자료.** 활성 `mart.open_auction_snapshot` build의 회차(`AuctionAttempt`) 1행이다. 계보(build·release·계산
버전·산출 시각)는 왼쪽 기둥 아래 줄로 늘 보인다(AGENTS 7). 목록 상한은 200행이고 더보기는 없다 — 상한 밖의 행에는
검색으로만 닿는다(EAT-206 결정, EAT-247). 열림 판정의 기준 시각은 서버 clock 하나다.

**구조와 순서.** 본문은 위에서 아래로 제목 → 머리 문장(`진행중 62건, 오늘 마감 5건이에요. 오늘 열린 공고는 …`) →
기준 줄(`09-16 09:12 기준 · 게시일이 관측되지 않은 공고가 9건 있어요`) → 마감 달력 → 검색 한 칸 → 목록이다. 탭 줄은
없다 — 세 수는 문장 속 링크이고 각 링크가 날짜 축을 건다(EAT-260, 사용자 결정 2026-09-17). 조건(프리셋·지역·품목·기초금액)은
왼쪽 기둥이 소유한다. 기둥은 `xl`(1280px)부터 셸 탐색 바로 옆에 **붙어** 서고(본문 카드 안에 띄우지 않는다, 구역 사이는
선 하나) 그 아래에서는 본문 위에 눕는다. 옆에 서는 폭에서 기둥은 **화면에 붙어 자기 스크롤을 갖는다**(사용자 요청
2026-09-17) — 목록이 200행까지 서므로 같이 흘러가면 조건을 바꾸려고 맨 위까지 되돌아와야 한다. 눕는 폭에서는 붙이지
않는다. 조건이 본문의 모든 수보다 앞(왼쪽·위)에 있는 이유는 조건이 "이 화면의 모든 수가
어떤 집합을 세는가"의 선언이기 때문이다(§6.4.1). 지역은 사업자 설정의 참가제한지역이 기본 게이트이고, `전체 보기`·`지역
바꾸기`가 그 사실을 말한다(EAT-167). 지역 축(공고지역)은 게이트와 **독립**이다 — 시도를 고르면 그 조회는 게이트를
걸지 않는다(둘은 다른 체계다, AGENTS 6). **시도 목록은 접지 않고 늘 펼쳐 둔다**(사용자 결정 2026-09-18) —
접어 두면 고른 시도 하나만 보이고 나머지 열여덟이 삼각형 뒤로 숨어 화면이 "이 지역밖에 없다"고 말하는
것처럼 읽힌다. 어느 지역으로 시작할지는 저장된 관심 지역이 정하고, 그것과 목록을 펼쳐 두는 것은 다른
문제다. 목록이 길어지는 것은 받아들인다 — 기둥은 `xl`에서 자기 스크롤을 가지므로 본문을 밀지 않는다.
시도 목록은 어휘 전체가 0건까지 서고, 시군구는 코드목록이 말한 상위
(`code_mapping`의 parent 관계) 아래 전부가 0건까지 선다 — 관측된 짝만 세우면 "경남에 김해밖에 없다"가 된다. `지역
미상`은 품목 미상과 같은 줄이라 시도를 골랐을 때 켜고 끌 수 있다(`regionUnknown=include`, EAT-260). 저장된 조건 한
벌은 화면에서 `프리셋`이라 부른다(`조합`이 아니다).

**목록의 행(날짜 머리 → 시각 묶음 → 카드).** 표가 아니다(EAT-260, 사용자 결정 2026-09-17 — "toss처럼 위계가 바로 서
있지 않다"). 묶음은 **두 단**이다. 위는 날짜 머리(`9월 18일 금 · 내일 · 144건`, 18/800)이고 그 아래가 시각 묶음
머리(`오전 9시 마감 · 3시간 뒤 · 2건`, 14/700 muted)이며 행에는 시각이 없다.

날짜를 한 단 위로 올린 이유는 반복이다. 시각 묶음마다 날짜를 적으면 하루치 서른 묶음이 전부 같은 글자로 시작해
날짜 경계가 시각 경계와 구분되지 않는다(사용자 지적 2026-09-17). 날짜는 바뀔 때 한 번만 말하고, 두 단은 크기와
굵기로 갈린다.

**날짜 머리는 스크롤을 따라 위에 붙는다.** 한 날에 백 행이 넘게 서므로 붙어 있지 않으면 몇 줄만 내려도 지금 보는
것이 언제 마감인지가 화면에서 사라진다. 셸 머리가 이미 위에 붙어 있어 그 높이(`--workspace-header-height`)만큼
내려 앉는다. 지난 시각의 묶음은 `지났어요`이고 흐리다(0건이 아니다). **묶음 머리에
상태색(red·amber)을 쓰지 않는다** — 오늘·내일이 본문, 그 뒤가 muted, 지난 묶음이 hint이며 급함은 색이 아니라
`3시간 뒤`·`내일` 글자와 마감 순 정렬이 말한다. 마감이 가까운 것은 결손도 사고도 아니라 관측된 일정이고, 오늘
마감이 0건인 날에는 첫 화면의 묶음 머리가 전부 `내일`이라 통째로 amber가 되어 §9.2가 경고한 대로 목록이
경고판이 됐다(design-judge 반려 2026-09-17). 행은 왼쪽 세 줄과 오른쪽
금액 두 줄이고 위계는 크기 넷(묶음 머리 18/800 · 기관 17/700 · 금액 19/800 · 본문 14)과 색 셋(본문·muted·hint)과
굵기로만 선다.

| 줄 | 내용 | 왜 이 자리인가 |
|---|---|---|
| 첫째 | 기관 이름(링크) · 품목 조각(링크, `외 N`) | 행을 여는 자리는 기관 이름이고 결정 화면을 가리킨다. 품목은 저장된 라벨의 첫 조각을 걸고 합성 라벨을 통째로 걸지 않는다(EAT-230). 라벨이 없으면 `품목 모름`. |
| 둘째 | 공고 제목(한 줄) · 공고번호(복사 손잡이) · `제한지역 미관측` · `재입찰`/`변경공고` | 제목은 상세 관측이라 없으면 `제목 미관측`이다. 공고번호는 eaT로 건너가는 손잡이다(EAT-248). 제한지역 미관측은 급한 일이 아니라 사실이라 색이 아니라 굵기다. 게시 종류도 같은 굵기이며 재입찰·변경공고에만 적는다 — 일반공고는 176,158/181,150이라 거기 붙는 표시는 신호가 아니라 배경이고, 미관측(eat-v5 전 해석)을 일반공고로 접지 않는다(EAT-262). 재입찰이면 셋째 줄의 `지난번`이 같은 판의 직전 시도일 수 있어 행을 다르게 읽는다. 지역은 행에 없다 — 기둥의 축이다. |
| 셋째 | `지금 N곳 · 지난번 N곳 (MM-DD) · 보통 N곳 N회 기준` — 세 절뿐이다 | eaT가 주지 않는 세 값이라 이 화면의 값어치가 여기다. 참여 0은 `아직 0곳`이고 굵지 않다. 단독입찰을 허용하지 않는 판이면 그 뒤에 `(혼자면 유찰)`을 붙인다 — 그 판의 0곳은 기회가 아니라 유찰 신호다(실측 181,150건 중 허용안함 180,703). 허용하는 판과 아직 못 본 판에는 붙이지 않는다(EAT-249). 못 센 판은 `참여 미관측`. 지난번은 같은 기관·같은 하한의 직전 개찰 회차 관측이고, 보통은 코호트 중앙값과 표본 수다(§8). |
| 오른쪽 | 기초금액 `N원` · `하한 N%` | 통화를 동반한 정확한 값이다. 예정가격은 없다. 하한은 열이 아니라 금액 아래 한 줄이고 관측하지 못하면 `하한 미확인`이다. |

낙찰 투찰률은 행에 없다 — 이 목록의 눈금(사정률)과 다르고 행마다 서면 앵커링이라 결정 화면으로 보낸다(PDR-0004).
`sm` 아래에서 금액은 세 줄 아래로 내려온다. 접히는 값은 없다.

**상태 계약.**
- 활성 build 없음: `수집 전` — 오류가 아니라 파생물이 아직 없는 정상 상태다(ADR 0011·0034).
- 조건 안 0건: 고른 조건을 문장이 되풀이하고(`품목 육류 · 기간 72시간 안 … 조건에서 열린 공고가 없습니다.`)
  `조건 모두 해제`와 `마감이 가장 이른 날`을 링크로만 내놓는다. 조건을 자동으로 넓히지 않는다.
- 조건 없이 0건: 조회 불가와 다른 문구다.
- 관측 결손: 품목 미상·게시일 미관측·제한지역 미관측은 §9.2의 neutral이며 수(`게시일 미관측 4건`)나 문구로 말한다.
  셀 수 없었던 수는 0이 아니라 `셀 수 없어요`다 — 0은 세었는데 없다는 말이라 사용자가 할 일이 다르다.
- 표본 부족: 보통은 표본 수를 함께 적을 뿐 문턱으로 값을 감추지 않는다.
- 검색 중: 검색이 지금 조건 안에서 세고 있음을 문장이 말한다(`지금 조건 안에서 "김해" · 84건`).

**밀도.** 본문 14px, 숫자는 tabular-nums다. 행은 세 줄(위아래 16px 여백, 행 사이 1px 안쪽 선), 묶음 머리 18px, 달력 칸
48px(두 줄), 조건 기둥의 줄 36px(15px 글자에 18px 네모), 검색 칸 44px. page-level 숫자 hero는 머리 문장의 `진행중` 건수 하나이고 같은 수를 축 줄·탭·제목에 다시
세우지 않는다(EAT-241·EAT-260). 기초금액 칸은 Enter로 제출하고 `적용` 버튼이 없다. 목록은 본문 폭(최대 1040px)을 다 쓰고 달력은 672px에서 멈춘다 — 두 주치 격자는 넓어질수록 읽기 어렵다.

**마감 달력.** 오늘부터 두 주치, 일곱 칸 격자다. 칸은 날짜와 건수 두 줄이고 왼쪽 정렬이다. 색 농도는 창 안 최댓값을
분모로 한 상대값(primary 10~52%)이며 수는 언제나 함께 적는다 — 농도만으로는 12건과 23건이 같은 칸이고 색을 못 보는
사용자에게는 아무 말도 하지 않는다. 지나간 날은 `지남`이며 0건이 아니다(열린 공고만 세는 목록에서 어제의 0은 질문
밖이다). 오늘 칸은 primary 채움에 primary-foreground 글자다. 선택 칸은 `aria-current="date"`와 2px 안쪽 링을 갖고,
**링은 채움과 다른 역할의 색**이어야 한다 — 오늘 칸의 링은 primary-foreground, 나머지는 primary다(primary 위 primary
링은 1:1로 사라졌다). 채운 칸의 날짜는 본문 색이고 빈 칸만 muted다(52% 농도 위 muted 날짜는 2.66:1이었다). 요일 줄은
칸 격자와 같은 gap·같은 안쪽 여백이다. 첫 진입에는 아무 칸도 선택돼 있지 않다(`closesOn: null`).

**대비와 조작.** 모든 칸·행의 글자는 그려진 픽셀 기준 4.5:1 이상이다(§11). 달력 칸 48px, 조건 줄 28px 이상, 페이저와
도구 줄은 32px 이상이다.

**범위 밖(별도 issue).** 표본 부족 gate 필드 하나만 남았다. 프리셋에 저장되는 `지역 미상 포함`은
EAT-267이 구현했고, 전역 `--hint` 토큰 대비는 이 화면에서 실측으로 통과했다 — 4.5:1 미만은 `·` 구분
글리프뿐이고 그것은 `aria-hidden` 장식이라 대상이 아니다(2026-09-17 계산값 측정).

### 10.5 넣을 공고 `/work` — 내가 넣을 만한 공고와 사업장별 값

펼침판(PDR-0038)이고 칸은 다섯이다. 사업장이 세 곳 이하면 `사업장별 eatbid 추천`이 빠져 넷이다. 첫 화면의 짜임은 [PDR-0053](decisions/0053-work-first-screen-by-deadline.md)이, 처음에 보이는 목록의 범위는 [PDR-0042](decisions/0042-work-opens-with-my-usual-notices.md)가,
이미 넣은 공고의 표시는 [PDR-0046](decisions/0046-home-and-detail-first-screens.md) 결정 6이, 값의 표시 형식은 [ADR 0074](../adr/0074-bid-value-shows-base-relative-percent.md)가 소유한다. 운영자가 업체를 골라 보는 화면(`?firm=`)은 옛 목록 꼴을 그대로 쓴다(`_browse/`).

- **머리:** 화면 제목은 읽기 도구에만 들리고, 눈에 보이는 제목은 목록의 머리가 맡는다. 사업장 고르기는 넓은 창에서는 위 머리에, 좁은 창에서는 맨 위 파란 칸에 두고, 사업장이 한 곳이면 두지 않는다. 이용권이 없으면 `이용권이 있으면 eatbid 추천을 볼 수 있어요`와 `이용권 보기`를 한 줄로 보인다.
- **`넣을 공고`(바탕 칸):** 다른 칸을 펼치지 않는 동안 늘 펼쳐 있다. 왼쪽은 마감하는 날과 시각으로 묶은 목록, 오른쪽은 고른 공고의 카드다. 목록은 100건씩 이어 읽고 값도 읽은 100건만 계산한다.
  - 머리에 `마감 전 N건`, `조건`, 거름이 걸려 있으면 `초기화`와 `전체 N건 보기`를 둔다. 걸려 있는 거름은 그 아래에 칩으로 서고 누르면 빠진다. 품목으로 거르는 동안에는 `품목 미표시 N건`을 함께 두고 눌러서 더하거나 뺀다.
  - `조건`을 누르면 학교·지역 이름 찾기와 `오늘 올라온`·`재공고`·`하한율 90%`·`하한율 88%`·`참가제한지역 모름`이 나온다. 건수는 그 거름을 켰을 때의 목록 건수와 같다.
  - 줄의 오른쪽은 사업장 수에 따라 다르다. 한 곳이면 값과 금액, 세 곳까지는 사업장마다 값 한 열, 네 곳부터는 사업장마다 작은 칸 하나다. 작은 칸은 자리가 곧 사업장이라 값이 없는 사업장의 칸도 남긴다.
  - eaT 기록으로 넣은 것이 확인된 공고에는 `넣음 N곳`이 붙는다. 읽기 전용이고, 기록이 없는 사업장에는 아무 말도 적지 않는다.
  - 카드는 마감까지 남은 시간, 고른 사업장의 값과 금액과 `복사`, 사업장마다의 줄(값, 금액, 복사), 지난 기록의 차례다. 복사하는 금액은 언제나 추천 금액이다.
  - 지난 기록은 `지난 낙찰`과 `자주 넣는 업체`다. 창이 높고 넓으면 둘을 나란히, 높기만 하면 사업장 줄 아래에서 탭으로, 낮으면 사업장 줄까지 탭 셋으로 바꿔 본다. 판정은 `_notices/utils/card-mode.ts`가 갖는다.
  - 조건에 맞는 공고가 없으면 카드 자리에 공고가 있는 다른 지역을 막대와 건수로 세우고, 누르면 그 지역을 더한다. 0건이 돼도 목록의 폭은 그대로다.
- **`오늘 마감`·`참가 제한 지역`·`품목`의 펼친 칸:** 왼쪽에서 고르고 오른쪽에 첫 화면과 같은 목록(`_notices/components/notice-beside.tsx`)을 둔다. 고르는 대로 목록이 바뀐다. 목록에서 공고를 누르면 칸이 닫히고 첫 화면의 카드가 그 공고로 선다. 좁은 창에서는 고르는 것이 위, 목록이 아래다.
- **`오늘 마감`:** 접은 칸은 오늘 마감하는 건수와 날짜 막대이고 막대 위에 건수를 적는다. 펼치면 날짜마다 건수를 적은 단추(누르면 그날만)와 그날의 시각별 막대다. 마감하는 공고가 있는 시각만 세운다.
- **`참가 제한 지역`:** eaT 참가제한지역으로 센다. 접은 칸은 고른 지역의 이름과 그 시도의 시군구 그림이고, 여러 시도에 걸치거나 고른 지역이 없으면 전국 지도다. 펼치면 시군구를 실제 자리와 비슷하게 놓은 타일에서 여러 개 고르고, `다른 시도 고르기`를 누르면 전국 지도로 간다. 고른 지역이 없으면 지도에서 시작한다. 타일의 자리는 `entities/sido-map/utils/seat-picture.ts`가 참가제한지역 코드로 갖고, 공고지역의 배치표와 섞지 않는다(AGENTS 6). 시군구를 고르면 `… 전체` 제한이 함께 켜지고 뺄 수 있다. 시군구의 건수도 그 전체 제한 공고까지 센다.
- **`품목`:** 접은 칸은 고른 품목과 건수가 많은 셋의 막대다. 펼치면 품목마다의 막대와 건수이고 여러 개를 고른다.
- **`사업장별 eatbid 추천`:** 접은 칸에는 넣은 공고 수(여러 사업장이 넣은 공고도 한 건)와 사업장마다의 막대(넣음, eatbid 추천, 값 없음)를 둔다. 펼치면 공고가 가로줄, 사업장이 세로줄인 표다. 칸에는 %만 적고 금액은 적지 않는다.
  - 표 머리의 사업장을 누르면 그 사업장의 공고만 마감 차례로 선다. 한 줄에 값, 금액, `복사`, `eaT에서 열기`가 있다. 왼쪽에서 사업장을 바꾸고, `표로 돌아가기`·Esc·뒤로 가기는 표로, `✕`는 첫 화면으로 간다.
  - 사업장이 두세 곳이면 목록 위의 사업장 이름이 단추이고, 누르면 같은 목록이 바로 열린다. 이때는 한 번에 첫 화면으로 돌아온다. 사업장이 한 곳이면 칸도 이름도 없다.
  - 사업장 수는 등록한 수로 센다. 머리에서 몇 곳만 골라도 칸이 사라지지 않고, 표에는 고른 사업장만 선다. 한 곳만 고르면 표 없이 그 사업장의 목록이다.
  - 수는 공고의 값과 넣은 기록을 함께 읽어야 말한다. 읽은 데까지만 셌으면 `마감이 빠른 100건 기준`을 적고, 표에서는 다 읽지 않은 묶음의 `넣음 N건`을 비운다. 넣은 기록을 못 읽었으면 수 대신 그것을 말한다. 값이 온 줄은 그대로 선다.
- **주소:** 거름, 펼친 칸, 머리에서 고른 사업장(`biz`), 사업장별 목록의 사업장(`only`)은 주소에 남는다. 처음의 `최근 넣은 지역`은 주소에 쓰지 않고, `전국`으로 푼 것은 주소에 쓴다. 좁은 창의 파란 칸에서 고른 사업장은 주소에 쓰지 않고 화면을 떠나면 잊는다.
- **창:** PC에서는 문서 높이가 창과 같고 표와 카드만 스크롤된다. 폭이 좁은 창(1024px 미만)은 카드 대신 아래에서 올라오는 판을 쓴다.
- **좁은 창의 첫 화면:** 위에서부터 파란 칸, 한 줄로 넘기는 조건, 목록, `오늘 마감`·`참가 제한 지역`·`품목`이다. `사업장별 eatbid 추천` 칸은 없다.
  - 파란 칸에는 값을 볼 사업장의 이름(누르면 바꾼다), 마감까지 남은 시간, 마감 전 공고 수, 그 사업장이 넣은 공고 수를 적는다. 100건까지만 읽었으면 그 아래에 `마감이 빠른 100건 기준`을 적고, 읽지 못했으면 `–`다.
  - 목록의 한 줄은 그 사업장의 값, 금액, `복사`다. 사업장마다의 작은 칸은 그리지 않는다. 줄을 누르면 판이 그 사업장으로 열린다.
  - 처음 20건만 세우고 `더 보기`로 잇는다. 그래야 아래 칸 셋에 닿는다. 내리는 동안 마감 날짜와 시각은 머리 아래에 붙어 있다.
- **하지 않는 것:** 정렬 고르기, 조건 저장, 넣음 체크 칸(eaT 기록으로 확인된 공고의 읽기 전용 `넣음` 표시는 둔다, PDR-0042 결정 7), 전체 검색 폼, 설명·안심 문장, 확률.

**왼쪽 메뉴(#241).** 넓은 메뉴는 236px(아이콘 옆 이름), `nav` 폭 경계(1101px) 아래는 92px(아이콘 아래 이름)다. `sm`(640px) 아래만
Sheet로 숨기고 머리 막대에 여는 단추를 둔다. 그 위 폭에는 머리 막대가 없고 명암 전환은 메뉴 아래에 있다. 오른쪽 도구 줄(관심·최근
본·내 공고 자리표)은 없앴다.

### 10.6 내 투찰 복기 `/review` — 결과 복기의 첫 조각

§10.1의 결과 복기 중 "화면이 보인 금액 → 결과" 두 단계만 먼저 세운다(PDR-0008). 오늘 투찰이 금액을 보일 때 금액·방법·반영 시각을
사용자 기록으로 남기고, 개찰 뒤에는 그 기록과 낙찰 금액·하한가를 사실로만 대조한다. 과거 금액을 최신 자료로 다시 계산하지 않는다.
월별 성적은 실제 낙찰 수 · 방법별로 그 금액이 1등이었던 공고 수 · 추첨 운을 뺀 기대 수를 공고 수·기간과 함께 쓴다.

### 10.7 전국 개찰과 다시 보기 `/openings` — 하루치 개찰과 공고 하나의 재생

주소 하나에 두 상태가 있다. `전국 개찰`은 그날 넣은 값·하한·낙찰값이 어디에 놓였는지, `다시 보기`는 한 공고의 하한과 낙찰이 어떻게 정해졌는지 답한다.
결정과 상태 표는 [PDR-0040](decisions/0040-daily-openings-picture-and-replay.md)이 소유한다. `전국 개찰`은 #1453, `다시 보기`는 #1294가 만들었다.

- 메뉴에 두지 않는다. `전국 개찰`은 홈과 머리 찾기에서, `다시 보기`는 홈의 내 결과와 공고 상세에서 들어간다. 새 결과 화면(#1180)이 병합되면 결과에서도 들어간다. 이 화면에서는 어느 메뉴도 켜지 않는다.
- 꼴은 판(`panels`)이고 좌우 여백 32만 남기고 창을 채운다. 뜻 색은 §9.3의 재설계 화면 넷(청록·호박·파랑·회색)을 따른다.
- 펼침판(PDR-0038)이 아니다. 그림 한 장이 화면을 채우고 문서 높이는 창과 같다. 공고를 열고 닫아도 그림 자리와 아래 줄의 높이가 바뀌지 않는다.
- 날짜·지역·범위·순서·사업장·공고는 주소에 남고 재생 여부는 남기지 않는다. 지역은 eaT 공고지역 시도다.
- 그림과 같은 자료를 표로도 읽는다. `md`(768px)보다 좁은 창은 표로 연다.
- 어두운 바탕은 `다시 보기`의 무대에만 쓴다. `다시 보기`는 `lg`(1024px)부터 열고, 그보다 좁은 창에서는 공고를 누르면 공고 상세가 열린다.

## 11. responsive와 접근성

폭 계층의 이름은 Tailwind 접두사 `sm`·`md`·`lg`·`xl`을 그대로 쓴다. 숫자의 원천은
`apps/web/src/styles/tokens/breakpoints.css`의 `@theme` 하나이고, JS hook과 e2e viewport는
`shared/lib/breakpoints.ts`로 같은 값을 읽는다(EAT-154). 시안 캔버스 1440px은 계층이 아니라 `xl`을 시안과
대조하는 폭이며 1280과 1440 사이에서 달라지는 동작은 없다.

| 계층 | 폭 | 배치 |
| --- | --- | --- |
| `xl` 이상 | 1280px~ | 목록 + persistent 판단 도크 또는 분석 main + 후보 rail. 보조 패널이 본문 옆에 고정된다. 도크가 열린 폭에서도 세 사업자 비교에서 핵심 identity를 보기 위한 가로 scroll을 만들지 않는다. |
| `lg` | 1024~1279px | 도크를 40~48% overlay로 열되 선택한 목록 행을 유지한다. 1100px 이하(`nav` 경계 아래)에서는 왼쪽 메뉴가 92px로 좁아진다. |
| `md` | 768~1023px | 목록과 도크를 master-detail 두 화면으로 전환한다. |
| `sm` | 640~767px | 일반 보기의 sticky 조건 줄과 과거 회차 표 집중 모드가 시작한다. 차트 전체보기는 이 경계 아래에서도 제공한다(EAT-214). |
| `sm` 미만 | ~639px | 작은 모바일(왼쪽 메뉴는 Sheet, 머리 막대에서 연다): 마감·상태 확인과 메모 조회를 우선하며 복잡한 chart 편집을 축소한다. 잘린 desktop 표를 그대로 스크롤시키는 것을 제품 완료로 보지 않는다. |

- 모든 상태는 WCAG AA contrast, 색 이외의 text/icon, 논리적 focus order를 가진다. 대비는 토큰 이름이 아니라 그려진
  픽셀로 잰다 — 농도를 섞은 배경 위의 muted 글자는 토큰만 보면 통과처럼 보여도 2.66:1까지 떨어졌다(EAT-229).
- 누르는 것(링크·버튼·칸·체크 줄)의 조작 영역은 최소 32×32px이고 텍스트 링크는 줄 높이를 다 채운다. 24px 아래는
  어떤 폭에서도 두지 않는다(WCAG 2.5.8의 24px은 하한이고 마우스·터치를 함께 쓰는 업무 화면이라 32로 잡는다).
- 후보 저장·결정 기록·NeaT 확인은 서로 다른 동사와 confirmation copy를 사용한다.

## 12. 첫 구현 범위와 후속

### V1에 포함

- 정확한 `Workspace × SupplierParty × AuctionAttempt × selected revision` target
- source-observed `award_bid_rate` 한 measure
- 사전등록된 cohort policy 한 종류와 requested/selected level
- `n`/포함·제외/기간/`as_of`/freshness/version과 품질 gate 결과
- 기술적 분포와 같은 member의 개별 근거 표
- 직접 입력한 후보 A/B/C와 evidence result 및 그 결과가 참조한 mart build에 묶인 candidate revision 저장
- 표본 0·부족은 후보 저장을 허용하되 과거 위치·대표 구간을 숨기고, mapping unknown은 cohort 분석을
  차단한다. 현재 사실 stale은 원문 재확인 전 빠른 결정을 제한하고, 과거 분석 stale은 마지막 검증
  snapshot과 지연을 함께 표시한다. partial은 이전 verified snapshot을 유지하며 quarantine은 발행하지 않는다.
- `BidWorkItem`에서 분석 상세를 열고 저장 후 같은 업무 셀로 돌아가는 얇은 연결

### V1에서 제외

- 추천값·추천범위·안전구간·낙찰확률
- chart/표 클릭에 의한 후보 자동 주입
- 복수예가 난수·1,365 조합·예정가 예측
- 경쟁사 강자 점수와 종합 전략 점수
- PDF/Excel을 신뢰의 대리물로 삼는 보고서
- Team 승인, SSO, ERP와 발주문서 화면
- 값↔금액 변환, 관측값을 후보로 가져오기, 자유 cohort 탐색
- 자동 다봉 해설과 rich raw-lineage browser
- 정정 필드 영향 diff, 전역 분석 메뉴, 앵커링 telemetry 전용 화면

### 바로 다음 연결

내부 개발은 distribution·replay·read contract를 먼저 만들지만 customer slice는 맥락 없는 분석실로
단독 출시하지 않는다. `BidWorkItem`에서 target이 고정된 얇은 분석 진입과 candidate return까지 함께
제공한다. 그다음 같은 `AnalysisEvidenceContract`를 판단 도크에 압축 임베드하고 candidate와 evidence
snapshot을 decision revision에 봉인한다. 이후 NeaT 사용자 확인, source 대조, 결과 복기를 한 사이클로
연결한다.

## 13. 화면 reference와 사용 범위

| reference | 가져올 것 | 가져오지 않을 것 |
|---|---|---|
| [비드큐 분석Q 1](../evidence/competitors/bidq-and-info21c/analysisq-1.png) · [2](../evidence/competitors/bidq-and-info21c/analysisq-2.png) · [3](../evidence/competitors/bidq-and-info21c/analysisq-3.png) · [4](../evidence/competitors/bidq-and-info21c/analysisq-4.png) | 한 공고 맥락에 사실·chart·계산 자료를 밀집 | 렌즈 수, 추천 구간, 난수 추출 |
| [EATGO 공개 navigation·FAQ](../evidence/competitors/eatgo/navigation-and-faq.md) | 견적→판단→결과 추적→시장 분석→납품으로 닫히는 제품 loop | `AI 분석` 아래의 장문 기능 메뉴, 검증되지 않은 확률·효과 claim |
| [발주처성향분석](../evidence/competitors/bidq-and-info21c/org-analysis.png) | 기간·기관 filter와 chart→근거 탐색 | 선이 많은 chart와 불명확한 단위 |
| [투찰금액결정](../evidence/competitors/bidq-and-info21c/price-decision.png) | 공고 identity를 계산 맥락에 유지 | 추천 2구간 선택, 사정률 추출, 자동 금액 적용 |
| [분석리포트](../evidence/competitors/bidq-and-info21c/report.png) | 공고 요약→분석 detail 구조 | 탭 수를 전문성으로 보이는 구성, Excel/인쇄 prestige |
| [토스증권 WTS](https://www.tossinvest.com/) | scan-first 계층, pane에서 context 보존, 절제된 semantic color | feed·소셜·시장 흥분도·추천 문법 |
| [Stripe reports](https://docs.stripe.com/revenue-recognition/reports) | summary→detail→source, period/as-of status | 결제 도메인의 카드·용어 복제 |
| [AlphaSense response citations](https://developer.alpha-sense.com/agent-api/response-parsing) | 답·hit에서 정확한 원문 위치로 이동하는 검증 흐름 | AI 요약을 source보다 앞세우는 hero |
| [Palantir Data Lineage](https://www.palantir.com/docs/foundry/data-lineage/overview) | last built·stale·생성 logic과 source lineage | 사용자 화면에 전체 pipeline graph 노출 |
| [UK dashboard guidance](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-testing-dashboards-for-design-and-accessibility/) | data 중심, 명확한 metadata·품질 문장, chart의 표 대체 | 통계 게시 dashboard의 구조를 제품에 그대로 복제 |

이미지의 정확한 provenance와 hash는
[`evidence README`](../evidence/competitors/bidq-and-info21c/README.md)가 소유한다. reference는 화면
문법의 증거이며 구현할 component 목록이 아니다.

## 14. 검증용 인터랙티브 프로토타입

[`분석 화면 프로토타입 기록`](prototypes/README.md)은 production `apps/web`과 분리한 화면 계약
검증물의 위치와 비권위 범위를 설명한다. Sites가 생성한 로컬 source workspace 자체는 embedded Git과
build artifact를 포함하므로 저장소 SSOT가 아니며 clean checkout의 필수 입력으로 사용하지 않는다.
최종 시각 방향은 세 reference의 평균이 아니라 다음 역할 분담으로 고정한다.

- 토스 계열: 사용자가 위에서 아래로 `현재 공고 → 비교 조건 → 관측 요약 → 개별 근거`를 한 번에 읽는 계층
- Vercel 계열: chart·table·선택 회차 inspector가 동일 member set을 공유하는 분석 workbench
- 한국 공공데이터 계열: 표본 수, 포함 조건, 원본 상태, 계산 version, 관측 불가를 숨기지 않는 신뢰 문법

프로토타입에서 확인할 핵심 interaction은 범위·품목·하한·기간 변경의 원자적 갱신, chart/표/inspector의
동일 회차 선택, 재구성 2등과 source-observed 내 투찰 overlay 분리, 직접 입력 후보의 과거 위치 확인이다.
프로토타입 fixture는 디자인 검토용이며 실제 분석 결과나 API contract의 근거로 사용하지 않는다.
