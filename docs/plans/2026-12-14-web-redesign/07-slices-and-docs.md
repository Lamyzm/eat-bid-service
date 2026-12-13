# 7. 바뀌어야 할 결정 문서와 구현 조각 전체

[목차로](README.md)

## 7.1 결정 문서 (구현 전에 먼저 — 문서 조각 P1~P4)

- **이 조각 목록은 잠정이다.** 핵심 화면 디자인 결과를 받은 뒤 확정한다(§7.4).
- 결정 문서 P1~P4는 이 계획 PR과 **나눠** PR #910이 맡는다: P1 = ADR 0121(Proposed), P2 = PDR-0032(Active), P3 = `screen-system` 폭 표·메뉴 주소·`map-design` 대체 표시·`ui-words`, P4 = T1 글자 규칙·부품판 치수. `state-words` §3.1 표 줄은 사전과 시험으로 묶여 있어 L2·A1이 코드와 같은 변경에서 더하고, `domain-and-data.md`는 M0가 고친다. #842는 닫았다(댓글에 PDR-0032 위치).

ADR·PDR 번호는 쓰는 순간 다시 확인한다(열린 PR #855가 ADR 0120, #842가 PDR-0031을 잡고 있다 — 메모 "ADR 번호 선점").

| 조각 | 문서 | 바뀌는 것 |
|---|---|---|
| P1 새 ADR(0121 안팎) "지도 화면을 결과·심화 분석에 합치고 수집 즉시 반영은 폴링 표지로 한다" | `docs/adr/` + README 색인 | ADR 0106을 **부분 대체**: 결정 3(칸 배치표·`/map` 화면) → 시도만 실제 모양(도형 web 자산 + 도형 `CodeScheme` + `core.code_mapping`), 시군구는 목록. 결정 1·2의 갈래 셋 → 참가제한지역 하나(`학교와 공고` 갈래 뺌). L105 "열 때 한 번 읽고 실시간 갱신 안 함" → 수집 표지 30초 폴링 + 바뀐 줄 읽기(§2), SSE 기각 까닭. 시도 지도 그리는 법(inline SVG, 지도 라이브러리 없음 — 0117은 점그림 결정이라 근거로 쓰지 않음). 결정 5(낙찰 소식 줄)는 결과 `내 지역 다른 공고`가 그대로 씀. `수집 늦음` 판정(§2.5). `product-and-quality.md:64`(실시간 플랫폼 비목표)와 맞는지 한 줄 |
| P1 같은 PR | ADR 0099(Proposed) | Accepted로 올릴지 — 업체 상세(§6.3)가 그 mart를 쓴다. 문 둘(약관·정정)의 상태를 적는다 |
| P2 새 PDR(0032 안팎) "결과는 두 탭, 심화 분석은 세 탭, 지도는 없다" | `docs/product/decisions/` | PDR-0027 결정 7·8(지도 기본 갈래·참가제한지역별 업체 갈래) 대체. PDR-0031(#842, Proposed)은 질문 Q1의 답대로: 살릴 결정(넣을 공고 30일 마감일 묶음·88% 빈칸·그림 아래 근거 한 줄)을 옮기고 #842는 닫음 . **PDR-0027 결정 3의 끝 문장**("투찰만 한 업체의 이름 목록은 두지 않는다")을 대체해 학교 상세 `이 학교에 자주 넣는 업체`를 연다(사장님 12-14 "전부 다 넣는다", §6.2). 업체 실명(결정 6)은 그대로, 고객 배정 숨김(PDR-0010)도 그대로 |
| P3 제품 문서 | `screen-system.md` | §4 폭 표: `fill` 상한 없음(:120·:643), 학교 wide → fill(:119), 업체 상세·업체 찾기·진행·오늘 수집 줄, 메뉴 주소 `/results`·`/analysis`. §3 옛 전역 표 정리. §10.4 옛 `/today` 절을 결과 두 탭 절로. 심화 분석 절 신설(세 탭·지역 상세). §7 상태 축에 `수집 중·늦음·자동 반영 멈춤` |
| P3 | `map-design.md` | 머리에 "화면 쪽은 P1 ADR·P2 PDR이 대체" 상자, :543(실시간 연출 금지)·§14.5(A안 `/map`)·§14.7(배경 지도 학교 점)·§8(칸 지도 비교) 대체 표시. 낙찰 소식 줄 규칙·50건 규칙은 심화 분석 절로 옮김 |
| P3 | `state-words.md` | 새 상태 코드: `intake.late`(수집 늦음), `intake.paused`(자동 반영 멈춤 — 단추 글), `intake.collecting`. §6 낡은 줄(채워진 셋) 고침. `page.maintenance`·`page.sign-in` 자리 채움 표시 |
| P3 | `ui-words.md` | 새 낱말 근거 표: `내 공고`·`내 지역 다른 공고`·`오늘 수집`·`자동 반영 멈추기/다시 켜기`·`수집 늦음`·`N분 전 들어옴`·`마지막 수집 N분 전`. `결과` 정의(:194) 넓힘. K1 글자 규칙(표 13px·굵기 400~700)을 T1 규칙 자리에 |
| P4 부품판·T1 글자 규칙 | `screen-system.md` §9.3 글자·§9.4 토대 표 | 최종 치수표(`kit/final/measure.md`) 기준: 글자 단 13·14·17·24·32(12 이하·16 금지, 굵기 400~700), 표 13px, 줄 40·머리 36·칩 28/7·메뉴 36/9·판 반경 12·요약 16, 줄 앞 모양 일곱, 조건 판 두 꼴과 숫자 뜻, 대비 결정(§8.3). 토큰 이름은 §8.2 |

- `docs/architecture/domain-and-data.md`: 새 mart `eligibility_round`(+ 기간 요약 표)·`firm_round_entry`, 열 `first_visible_at`·`result_visible_at`, 시도 도형
  `CodeScheme`과 `code_mapping` 줄을 같은 조각에서 더한다(AGENTS "데이터 모델 변경은 domain-and-data.md").
- `docs/architecture/c4.md`·`arc42.md`: 폴링은 기존 web → server라 바뀌지 않지만, **web → extension 통로(X1)는 새 컨테이너 사이 선**이라 c4 컨테이너 그림과
  arc42 경계 절을 X1의 ADR 메모와 같은 조각에서 고친다(AGENTS "시스템 경계 변경은 c4.md와 arc42.md").
- 지도 issue #811~#817(지도 4~10)은 P1 병합 뒤 다시 쓰거나 닫는다: #811(mart) → M1로, #812(칸 배치표)·#814(칸 화면)·#817(학교 점) 닫음, #813(칸 읽기)·#815(업체 갈래)·#816(다른 지역 보기) 닫고 이 계획 조각으로.

## 7.2 공용 토대 조각

| 조각 | 내용 | owned path | 앞 | 병렬 | 시험 |
|---|---|---|---|---|---|
| M0 표·등록 한 번 | 이번 묶음 첫 물결의 **모든** 새 표·열·인덱스를 마이그레이션 하나로: `mart.eligibility_round`·`eligibility_area_period_summary`, `first_visible_at`·`result_visible_at`, `ingest_run_mode_status_ended_idx`, `app.principal.welcomed_at`. mart 이름 등록 다섯 곳(`martNames`, `mart.build` 이름 CHECK, `MartName`, 보존 `RETENTION`, `MART_TABLES`)도 여기서 | `packages/db/src/schema/{mart,ingest,app}/**`의 해당 파일, `packages/db/drizzle/**`, dataplane mart 등록 상수 | P1 | 다른 조각과 병렬 시작 가능(첫 칸) | 마이그레이션 시험(빈 DB·운영 사본), 등록 다섯 곳이 맞물리는 검사, `first_visible_at` 앞 build 이어 받기 pytest |
| T0 테마 토큰 · K0 공용 부품 | §8.5 — **T0이 구현 첫 조각**, K0은 T0 뒤 | §8.5 | P4 | §8.5 | §8.5 |
| E1 값 칸·분포 그림 entity | `entities/bid-value-cell`(넣을 공고·공고·학교·지역 상세), `entities/area-distribution`(ECharts 분포, 공고·지역 상세). 값 칸 표시 갈래는 서버 셀 union과 **1:1** — 화면이 갈래를 더하거나 합치지 않는다 | `apps/web/src/entities/{bid-value-cell,area-distribution}/**` | W1(셀 schema), K0 | 화면 조각보다 먼저 | union 갈래마다 단위, 88% `–`, ECharts 지연 로딩 |
| X1 웹 → 확장 통로 | 확장 manifest `externally_connectable`에 웹 origin, 확장이 있는지·`공고 열기` 메시지, 웹 쪽 감지 hook. ADR 0077·0078에 덧붙임 메모, c4·arc42 | `apps/extension/{public/manifest*,src/background*}`, `apps/web/src/capabilities/extension-bridge/**` | #904(확장 진행)와 파일 순서 맞춤 | W2와 병렬(X1 전엔 eaT 새 창) | 확장 e2e(fake-eat), 확장 없음 갈래, 다른 origin 거절 |
| N1 메뉴 주소·폭 목록 | `nav-config.ts`의 `결과`·`심화 분석` 주소, 옛 주소 redirect 확인, `layout-width`의 `ROUTES`에 새 주소 모두 | `apps/web/src/shell/layout/nav-config*`, `apps/web/e2e/layout-width.spec.ts`의 `ROUTES` | R2, A3, A4, A5 | — (마지막) | nav-config 시험, menu-instant e2e, layout-width 5폭 |

- 메뉴 주소는 화면 조각이 아니라 N1이 한 번에 바꾼다. 화면 조각은 옛 주소를 지우면서 redirect만 더하므로, 메뉴가 잠시 옛 주소를 가리켜도 redirect로 간다
  (같은 파일을 두 조각이 동시에 쓰지 않게 — AGENTS 20). 단 `nav-config.ts` 머리 주석이 "주소를 바꾸면 같은 변경에서 메뉴도"를 요구하므로,
  화면 조각 PR 본문에 "메뉴는 N1, 그 사이 redirect"를 적고 N1을 마지막 화면 조각 바로 뒤에 낸다.

## 7.3 순서와 lane

같은 파일을 만지는 조각은 병렬이 아니라 **lane 하나에서 차례로** 간다(AGENTS 20).

| lane | 함께 만지는 파일 | 차례 |
|---|---|---|
| 마이그레이션 | `packages/db/drizzle/**`, 마이그레이션 일지 | M0 → M3(시드) → M4 → F1(`firm_search_usage`) |
| 계약·서버 | `packages/contracts/src/api/v1/registry.ts`, `openapi.json`, 서버 모듈 등록 파일 | L1 → W1 → R1 → A1 → A2 → D1 → D3 → F1 |
| dataplane mart | mart 빌더 등록·WorkflowTemplate 단계 | M1 → M4 (replay·백필 제출은 한 번에 하나, heavy-lock) |
| `next.config.ts` | redirect 줄 | R2(`/today`) → A3(`/floor`) |
| 테마·머리·메뉴 | `styles/themes/eatbid.css`, `shell/layout/**` | T0 → S1(`--container-*`) → N1 → F2(머리 검색 칸) |

```text
P1 P2 P3 P4 (문서, 사장님 확인)
   │
   ├─ M0 표·등록 ──┬─ M1 참가제한지역 mart ─┐      ┌─ M3 도형 시드
   │              │                         │      │
   │              └─ 계약 lane: L1 → W1 → R1 → A1 → A2 → D1 → D3 → (ADR 0099·M4 뒤) F1
   │
   ├─ T0 테마 토큰 ─ S1 껍데기·폭,  K0 공용 부품,  S2 상태판,  S3 공통 모달   ← 웹 토대, 계약 lane과 병렬
   │                  │
   │                  ├─ L2 live-intake (L1 뒤)    E1 값 칸·분포 (W1 뒤)
   │                  ├─ W2 넣을 공고 · R2 결과 · A3 내 지역·전국 → A4 오늘 수집 · A5 지역 상세 · D2 공고 · D4 학교
   │                  └─ S4 문 화면 (S2 뒤)
   ├─ X1 웹 → 확장 (#904와 순서 맞춤)
   └─ N1 메뉴·폭 목록 (화면 조각 끝) ─ F2 업체·검색 (F1 뒤)
```

- 화면 조각끼리는 owned path가 겹치지 않아 병렬이다(W2·R2·A3·D2·D4). 단 `next.config.ts`는 R2 → A3 차례.
- 운영 쓰기(Argo replay 제출)는 사장님 확인.
- 화면 조각마다 apps/web AGENTS "디자인 리뷰" 절차(참고 조사·스킬 다섯·소리 내 읽기·1366×768 스크린샷)와 design-judge를 거친다. 이 계획은 시안을 새로 만들지
  않으므로 각 화면 PR의 `시안` 줄은 위 시안 링크를 적는다.
- 시험 범위 공통: 계약 바꾼 조각은 `pnpm architecture:check`·`contracts:check`·`contracts:python:check`, mart 조각은 dataplane pytest + 마이그레이션 시험,
  화면 조각은 표시 모델 단위(bun) + 해당 e2e. `layout-width`의 `ROUTES`는 N1이 한 번에 더한다.

## 7.4 이번 묶음 범위 (2026-12-14 사장님 "핵심 쪽 먼저")

- **조각 목록은 핵심 화면 디자인이 끝난 뒤 확정한다.** 디자인 세션이 핵심 화면을 최종 부품판 문법으로 모두 그려 사장님 확인을 받으면, 그 결과를 이 계획에
  반영하고 조각 issue를 만든다. 그 전에는 조각 issue를 만들지 않는다(총괄 12-14 정정).
- **핵심(이번 묶음):** 넣을 공고, 결과, 공고 상세(개찰 전·뒤), 심화 분석 세 탭, 지역 상세, 학교 상세, 업체 상세, 앱 껍데기, 상태판, 모달.
  핵심 화면 안에서 확정 구조에 빠져 있던 것도 넣는다(총괄 기능 대조 12-14):
  - (a) 기록이 적은 업체·처음 넣는 품목의 값 칸 표시(#502, #505) — 값 칸 union 갈래 하나 더(서버가 판정, 화면은 그대로 그림). E1·W1.
  - (b) 학교 상세 `기초금액 × 참여 업체` 산점도(#728), 공고 상세 값 자리 그림의 다른 업체 점(#722) — PDR-0021 결정 1·2. D2·D4.
  - (c) 개찰 뒤 공고 상세의 명단과 전체 분석(구조 원본 `notice-hd/01-plan.md` 1.2~1.4, 업체 실명). D1·D2.
  - (d) 학교 상세 `이 학교에 자주 넣는 업체`와 PDR-0027 변경(PDR-0032 결정 7, PR #910). D3·D4.
  - (e) 계정의 사업장 여럿 중 어느 곳이 값을 받는지 가르는 표시(12-11 "계정당 하나"와 맞춤) — 값 칸 union의 `not-receiving` 갈래와 `business-picker` 표지. E1·K0.
- **확장 `이 공고` 탭**은 확장이 주 채널이라 핵심이지만, manifest가 #904와 겹치므로 #904 다음 차례(X1과 함께).
- **다음 묶음(이번에 빼고 이름만 둠):** 가입과 약관 동의(문 화면 S4의 가입 부분), 내 계정(준비 순서·요금·청구서·지난 리포트), 도움말 `/help`, 알림,
  성적의 월간 리포트·인쇄, 값 계산 방법 표시·바꾸기, 통합 검색 확장(학교·지역·공고번호 결과 줄), 이용권 대기 화면.
- **지도 issue:** #811~#817은 닫았다(이유와 새 위치를 댓글로). #809(낙찰 소식 조회)·#810(`/map` 첫 화면)은 총괄 판단을 기다린다.

## 7.5 이 계획 밖(따로 issue)

- 성적(`/review`)·진행(#904)·확장 탭: 폭과 부품만 이 계획을 따르고 화면 설계는 각 issue. X1은 #904와 파일 순서만 맞춘다.
- 수집 예약 시각표를 읽어 밤·주말의 늦음을 가르기(§2.5 끝).
- 성수기 회차 40~66분(#907) — 원인 조사가 끝나면 `수집 늦음`의 90분 기준을 다시 본다.
- 랜딩(L1 확정)은 이 계획 밖.
