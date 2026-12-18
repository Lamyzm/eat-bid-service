# 웹 화면 재설계 — 구현 전 화면별 설계 (2026-12-14)

- 상태: 사장님 확인(12-14), 구현 조각은 issue #911~#939로 확정. 작업 범위·상태의 원천은 GitHub issue다(ADR 0073). 이 문서는 실행 당시 계획 기록이며 결정의 권위는 아니다 —
  결정은 §7.1의 ADR·PDR이 소유한다(docs/README §2 "구현 계획").
- 입력: 확정 와이어(https://claude.ai/artifact/S6sts3rXKx3opQrZXx3kUg), R3·W3(https://claude.ai/artifact/EZdfKvKNr4ZpnwS6DrXzCg),
  부품판(https://claude.ai/artifact/A1ip7YhPKZFTanU5ZJVnJV), 폭 조사(https://claude.ai/artifact/XDZuufvWNf5uegEZLFwPjK#width),
  최종 부품판·치수표(https://claude.ai/artifact/Q7SA2xfdaGSgvxAjdikZ2k, 디자인 인계 `kit/handoff-impl.md`),
  12-13·12-14 사장님 결정(지도 합침, 결정 열둘, 부품판 K1+K2, 오늘 수집 L3, 업체 실명·자주 넣는 업체 목록), 코드 조사(2026-12-14 `main` f6e3b418).
- 이 세션은 설계만 했다. 제품 코드·시안은 바꾸지 않았다.
- **화면마다 확정 시안은 [`docs/product/design-sources.md`](../../product/design-sources.md) 한 곳이 소유한다**(2026-12-18, #1102). 위 입력 링크 가운데
  T1·부품판 세 갈래처럼 뒤의 확정본이 대신한 것은 `폐기`, R3·W3는 core9에 없는 상태만 보는 `참고`로 표시했다. 구현 brief와 화면 PR의 `기준 시안`은 장부를 따른다.

## 파일

| 절 | 파일 | 화면 |
|---|---|---|
| 1 | [01-shell-doors-states-modals.md](01-shell-doors-states-modals.md) | 앱 껍데기(메뉴·머리·폭), 문 화면(로그인·가입·이용권 없음·첫 화면·404), 상태판, 공통 모달 |
| 2 | [02-live-intake.md](02-live-intake.md) | 수집 즉시 반영 공용 틀(결과·넣을 공고·오늘 수집) |
| 3 | [03-work.md](03-work.md) | 넣을 공고 |
| 4 | [04-results.md](04-results.md) | 결과 `내 공고 \| 내 지역 다른 공고` |
| 5 | [05-analysis.md](05-analysis.md) | 심화 분석 `내 지역 \| 전국 \| 오늘 수집`, 지역 상세 |
| 6 | [06-details.md](06-details.md) | 공고 상세(개찰 전·뒤), 학교 상세, 업체 상세, 머리 검색·업체 찾기 |
| 7 | [07-slices-and-docs.md](07-slices-and-docs.md) | 바뀔 ADR·문서, 구현 조각 전체와 순서, 이번 묶음 범위, 확정 조각 issue(#911~#939) |
| 8 | [08-theme-kit.md](08-theme-kit.md) | 최종 부품판 → web 테마·shadcn(첫 조각 T0), 대비 충돌, 조건 판 숫자 뜻, 부품판 검사 옮기기 |
| 9 | [09-components.md](09-components.md) · [09-components-screens.md](09-components-screens.md) | 컴포넌트 분해 — 나누는 규칙, shadcn 대응표, 직접 만드는 부품, 공용 경계, 화면별 트리(#941) |
| 10 | [10-next-batch.md](10-next-batch.md) | 다음 묶음(2026-12-18, #1089) — 가입·약관, 내 계정, 알림, 월간 리포트, 이용권 대기의 추천안과 구현 조각, 사장님 확인 |

## 지금 코드에서 알게 된 것 (설계를 바꾼 사실)

1. **즉시 반영은 처음부터 짓는다.** web·server·contracts 어디에도 SSE·푸시가 없다. #634(PR #790)는 수집 쪽 "처음 본 시각"·지연 view였다.
   폴링은 운영자 수집 관제 하나. 게다가 ADR 0106 L105와 map-design.md:543이 실시간 갱신을 **금지**하므로 새 ADR이 먼저다.
2. **화면에 줄이 보이는 때는 run이 아니라 mart build가 바뀐 때다.** run이 발행돼도 활성 build 전에는 줄이 없다. 수집 표지는 둘을 함께 싣는다(§2.3).
3. **참가제한지역 축이 mart에 없다.** `mart.org_round_summary`의 지역 열은 eaT **공고지역**이다. 심화 분석·지역 상세는 모두
   참가제한지역 기준이라 자기 build를 갖는 새 mart `eligibility_round`가 먼저다(§5.2, 조각 M1).
4. **지도 자료는 아무것도 구현돼 있지 않다**(ADR 0106은 설계만). 그래서 합침으로 버리는 코드는 없고, 지도 issue #811~#817만 다시 쓴다.
5. **차트는 직접 SVG뿐이다.** `echarts`·`leaflet`·`react-leaflet`은 선언만 있고 쓰이지 않는다. ADR 0058(분포·추이 = ECharts)과 0117(초점 점그림 = inline SVG)을 그대로 따른다.
6. **업체 10곳+ 계정에서 사업장마다 부르는 읽기가 셋이다**(장부·값·성적). 계정 단위 operation으로 바꾼다(§4.2, §6.1).
7. 지금 주소는 `/today`(결과)·`/work`·`/review`·`/floor`(심화 분석)·`/auctions/[id]`·`/organizations/[id]`. 업체 상세·업체 찾기·지역 상세·전국·오늘 수집 화면과
   그 operation은 없다(운영자 `/admin/firms`만 있음).
8. shadcn은 Base UI 바탕(`base-nova`)이다. Drawer·Toast도 Base UI다(vaul·sonner 아님).
9. **API 역할(`eatbid_api`)은 `ingest.attempt_first_seen`을 못 읽는다.** 줄이 들어온 시각은 mart 열(`first_visible_at`·`result_visible_at`)로 싣는다(§2.3).
10. **웹 → 확장 통로가 없다.** `eaT에서 열기`가 확장에 신호를 보내려면 `externally_connectable` 조각(X1)이 먼저다(§3.4, §7.2).
11. 지금 web의 서버 읽기는 로그인 쿠키를 동반(`privateServerRequest`)하므로 공개 사실도 `use cache` 대상이 아니다.

## 공통 결정

- **겉모양은 모두 최종 부품판**에서, 구조는 와이어·고해상도 시안에서 가져온다. 테마 토큰(T0)이 구현 첫 조각이다(§8).
- **업체 이름은 실명**이고 고객 배정만 숨긴다(§6 머리). 투찰만 한 업체 이름 목록(학교 상세 `자주 넣는 업체`)은 PDR-0027 결정 3을 바꾸는 새 PDR 뒤(§7.1 P2).

- **route:** 탭은 주소 조각(`/results`·`/results/others`, `/analysis`·`/analysis/national`·`/analysis/today`), 머리·탭 줄은 layout이 소유. parallel route는 쓰지 않는다
  (칸이 따로 주소를 갖지 않고 Suspense로 충분). 걷는 주소(`/today`·`/floor`)는 영구 redirect. 상세 셋은 주소를 유지하고 속을 다시 짓는다.
- **경계:** 와이어의 점선 칸 하나 = `<Suspense>` 하나 + `SectionBoundary` 하나. 예상된 실패·빈 상태·`unknown`·50건 미만은 로더 `{kind}` union.
- **server/client:** 공개 사실은 server 렌더(`use cache`는 쓰지 않음 — 사실 11), 내 사업장 겹침과 새 줄이 끼는 목록만 client 잎. 목록 첫 자료는 TanStack Query
  prefetch + `HydrationBoundary`로 넘기고 props로 본문을 넘기지 않는다. 형제 칸의 읽기는 동시에 시작한다(vercel-react-best-practices: waterfall 없애기).
  `next-best-practices` 스킬은 이 저장소에 없어 vercel-react-best-practices와 apps/web AGENTS(Cache Components 규칙)로 갈음했다.
- **공용으로 올리는 것:** entity `bid-value-cell`·`area-distribution`(조각 E1), `business-picker`(지금 두 사본), `sido-map`(전국·오늘 수집), `area-figure`, `row-mark`;
  capability `live-intake`(세 화면의 멈춤·알림·강조). 그 밖은 화면 사사 폴더(apps/web AGENTS "두 곳에서 쓴다는 이유만으로 capability를 만들지 않는다").
- **재현 정보(AGENTS 7):** 분석 응답 `meta` = `martBuildLineageSchema` + `sampleCount` + `period`. 화면에는 `공고 N건 · 기간 · 산출 시각` 한 줄, build·계산 버전은 응답과 운영 화면에만.
- **성수기:** 모든 새 읽기는 조각 PR에서 11월 성수기 build로 `EXPLAIN (ANALYZE, BUFFERS)`를 재 적는다. 목록은 keyset 100줄(오늘 수집 20줄, 다른 공고 30줄).
- **lane:** 계약 registry·마이그레이션·mart 등록·`next.config.ts`·머리 파일을 만지는 조각은 lane 하나에서 차례로 간다(§7.3). 첫 물결의 새 표·열은 M0 마이그레이션 하나.

## 라이브러리

| 쓰임 | 고른 것 | 까닭 |
|---|---|---|
| 표 | `@tanstack/react-table`(`shared/ui/data-table`) | 이미 있음, 열 고르기·정렬. 가상화 없음(100줄 쪽) |
| 분포·추이 그림 | ECharts(`echarts/core` 필요한 것만, client 잎 dynamic import) | ADR 0058 |
| 점 그림·값 자리 한 줄·시도 지도 | inline SVG | 점그림은 ADR 0117, 시도 지도는 P1 새 ADR(초점·이름·확대 없음). 지도 도형은 `@svg-maps/south-korea` path(CC BY 4.0)를 자산으로 |
| 조건 판·hover 요약·묶음 펼침·모달 | shadcn `Popover`·`HoverCard`·`Collapsible`·`AlertDialog`·`Dialog`·`Drawer`·`Command` | 모두 설치됨 |
| URL 상태 | nuqs | 이미 씀 |
| 서버 상태·폴링 | TanStack Query(`refetchInterval`, 보일 때만) | SSE 기각(§2.2) |
| 문 화면 그림 | Fluent 움직이는 그림(MIT) WebP 자산 | 12-13 확정 |
| **새 의존성** | 없음 | `leaflet`·`react-leaflet`은 쓰지 않으므로(Q2 답) A3에서 지운다 |

## 사장님께 여쭌 것 — 답: 일곱 모두 추천대로(2026-12-14 "추천대로할게", 총괄 전달)

1. **PR #842(PDR-0031, 심화 분석 작업대)** — 추천: 닫고, 살아남는 결정(넣을 공고 30일 마감일 묶음·88% 빈칸·그림 아래 근거 한 줄)만 새 PDR로 옮긴다. 까닭: B안·지역 상세 와이어가 같은 화면을 다르게 정해 두 문서가 부딪친다.
2. **학교 위치 작은 지도**(공고·학교 상세 맨 아래) — 추천: 이번에는 빼고 주소 한 줄 + `지도에서 보기`(새 창). 까닭: 배경 지도는 외부 지도 서비스 키·약관이 따로 필요하고 시군구 실제 모양도 안 하기로 했다.
3. **`수집 늦음` 기준** — 추천: 마지막 수집 30분이 지났고 **도는 수집도 없을 때**(돌고 있으면 90분 넘어야) 늦음. 까닭: 성수기 수집 한 번이 40~66분이라 30분만 보면 성수기 아침마다 정상인데 늦음이 뜬다(#907).
4. **공고가 적은 지역** — 추천: 50건 미만 하나로 통일(숫자 `–`, 그림 자리에 공고 표). 까닭: 와이어의 "30건 미만 공고 적음"과 12-14의 "50건 아래 `–`" 두 기준이 남아 있다.
5. **업체 상세·업체 찾기 공개** — 추천: 이번 묶음에서 만들되 다른 화면에서 가는 링크는 문 둘(eaT 약관 확인·이름 내리기 처리)이 끝날 때 켠다. 까닭: 구현 순서는 막지 않고 공개 판단만 남긴다.
6. **시도 지도 출처 표기** — 추천: 도움말 화면 바닥에 `지도: @svg-maps/south-korea (CC BY 4.0)` 한 줄. 까닭: 이미 시안이 쓴 도형이고 라이선스가 출처 표기를 요구한다.
7. **웹 → 확장 통로(X1)** — 추천: 이번 묶음에 넣되 #904(확장 진행) 뒤 차례로, 그 전에는 `eaT에서 열기`가 eaT 공고를 새 창으로 연다. 까닭: 와이어의 `eaT에서 열기`는 확장이 받아야 값 칸까지 이어지는데 지금 통로가 없고, 확장 manifest를 #904와 함께 만지면 겹친다.
