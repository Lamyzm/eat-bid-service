# 5. 심화 분석 — `내 지역 | 전국 | 오늘 수집` + 지역 상세

[목차로](README.md) · 시안: 내 지역 B안(https://claude.ai/artifact/LeWLNUusR962CBVKpMNRvF `b.html`, 구조만 확정), 전국 `824-design-loop/v-t`,
오늘 수집 L3(`live-hd/l3`, `live-hd/12-decision.md`) + K1 `kit/final/l3.html`, 지역 상세 와이어 `Region` + `merge-map/09-decisions-12-14.md` 7~9.
폭은 모두 **fill**(상한 없음, 1366 한 칸 → 1920 둘 → 2560 셋 → 3440+ 넷).

## 5.1 주소

| 화면 | 주소 | 비고 |
|---|---|---|
| 내 지역(첫 탭) | `/analysis` | `/floor`는 걷고 영구 redirect `/floor → /analysis` |
| 전국 | `/analysis/national` | |
| 오늘 수집 | `/analysis/today` | |
| 지역 상세 | `/analysis/areas/[eligibilityAreaId]` | id는 참가제한지역 code value의 숫자 id(AGENTS 2). 탭 줄 밖, 빵부스러기 `심화 분석 › 전국 › 경남 › 김해시 제한` |

`app/(workspace)/analysis/layout.tsx`가 제목·탭 줄(`<nav>` 링크)을 소유한다. 지역 상세는 탭 줄 없는 다른 layout(`areas/[id]/layout.tsx`가 덮지 않도록
route group `(tabs)`로 세 탭만 묶는다: `analysis/(tabs)/{page,national,today}` + `analysis/areas/[eligibilityAreaId]`).

## 5.2 공통 자료 — 참가제한지역 회차 mart (새, 조각 M1)

세 탭·지역 상세의 숫자(공고 수·학교 수·보통 참여·낙찰 값 가운데·하한선과 차이·하한미달 비율)는 같은 줄에서 나와야 화면마다 어긋나지 않는다.
달 집계(구간 bins)는 버렸다 — 가운데값이 구간 근사가 되고, 학교 수처럼 겹치지 않게 세는 값은 달을 더할 수 없고, 조건(품목·기초금액 범위)이 늘 때마다 차원이 터진다.
대신 **회차 × 참가제한지역 한 줄**을 두고 질의가 정확히 센다.

```text
mart.eligibility_round                         -- 새 mart 이름, 자기 build·region_scheme(eaT 참가제한지역)
  PK (build_id, auction_attempt_id, eligibility_area_code_value_id)
  opened_at, organization_id, award_method_code_value_id, floor_rate, item_class_code_value_id, base_amount
  participant_count, result (union 값), winner_supplier_party_id, awarded_rate, above_floor_pp
  below_floor_bid_count, bid_count, joint_area (bool), whole_sido (bool)
  index (build_id, eligibility_area_code_value_id, opened_at desc)

mart.eligibility_area_period_summary           -- 같은 build, 조건 없는 고정 기간(12달·6달) 값을 미리 계산
  PK (build_id, eligibility_area_code_value_id, period)   -- 전국·내 지역 첫 화면이 읽음
```

- **왜 `org_round_summary`의 자식 표가 아닌가.** 그 mart의 `region_scheme`은 eaT 공고지역이고 `mart.build`는 build마다 체계 하나다(ADR 0106 결정 2).
  참가제한지역 줄을 같은 build에 넣으면 한 build에 체계 둘이 섞인다(AGENTS 6). 그래서 자기 mart 이름·build로 둔다.
- 원천: core `auction_revision`의 참가제한지역 code value + 개찰 사실(dataplane `eligibility_round.py`). 원자적 활성화(ADR 0034).
- 성수기 크기: 경남 김해시 제한 12달 수천 줄 안. 조건이 붙은 가운데값은 `percentile_cont`를 이 인덱스 범위에서 바로 구한다 → A1에서 11월 build로 EXPLAIN.
- 재현 정보: `mart.build`(calc_version·builder_version·source_release_id·computed_at)가 build 단위로 갖는다. 응답 `meta`는 `martBuildLineageSchema`
  (`values/mart-lineage.ts`) + `sampleCount` + `period`를 싣는다(AGENTS 7). **화면에는** `공고 N건 · 2025-12 ~ 2026-11 · 12-14 07:40 계산`
  한 줄만 둔다. build·계산 버전은 응답과 운영 화면에만(ui-words "쓰지 않는 말").
- **50건 규칙:** 고른 기간·조건의 공고가 50건 미만인 칸은 숫자 대신 `–`(12-14 결정 8). 판정은 서버가 `{ kind: 'value' | 'too-few', count }`로 돌려준다 — 화면이 숫자로 다시 가르지 않는다.
- ADR 0106 결정 1·2의 "갈래마다 자기 지역 체계 mart"를 **참가제한지역 하나**로 줄인 것이다(`학교와 공고` 갈래 뺌, 12-14 결정 6). → 새 ADR.
- **이미 있는 것.** `getBusinessAreaAnalysis`(`GET /v1/me/businesses/{id}/area-analysis`, `include=explore`)가 사업장 하나의 지역 분석을 낸다.
  새 operation이 같은 질문을 계정 단위로 맡으므로 A1에서 그 소비자(`/floor`)와 함께 걷는다 — A3가 `/floor`를 지울 때 operation도 지우고 그 전에 다른 소비자가 없는지 grep.

## 5.3 내 지역 (B안 목록 + 펼침)

화면 질문: **내 사업장이 넣을 수 있는 지역마다 요즘 낙찰이 어디에 모이나.**

| 칸 | 자료 | API |
|---|---|---|
| 왼쪽 목록: 내 지역(참가제한 시군구·시도 전체 제한)마다 공고 수·낙찰 값 가운데(하한선 위 %p)·열린 공고 수 | `eligibility_area_period_summary` + 열린 공고 수(`open_auction_snapshot`) | 새 `getMyAreasOverview` |
| 오른쪽 펼침: 분포 그림, 내 사업장 성적(사업장마다 한 줄), 지금 열린 공고 | 분포 bins, 성적 장부, 열린 공고 | 새 `getAreaDistribution`(§5.6과 같은 것), `getMyAreaRecord`, `listOpenAuctions`(`eligibilityArea[]`) |

- **`getMyAreasOverview`** · `GET /v1/me/areas/overview?period=12m|6m` → `{ areas: [{ eligibilityAreaId, label, sido, auctionCount, median: {kind,…}, openCount, firms: [businessId] }], meta }`.
  내 지역 = 계정 사업장의 참가제한지역 합집합(§4.3 규칙과 같은 함수, 서버 application 한 곳).
- 고른 지역은 주소 `?area=` (nuqs). 펼침 판은 고를 때마다 서버 왕복이 아니라 client query(목록은 그대로, 판만 Suspense) — 같은 화면 안 보기 전환이라.
- 넓은 폭: 1920에서 목록 | 판, 2560부터 판 안이 그림 | 성적·열린 공고 두 칸.

## 5.4 전국 (v-t, 지도 합침)

| 칸 | 자료 | API |
|---|---|---|
| 시도 실제 모양 지도: 낙찰 공고 수 사분위 색 + 참여 가운데, 시도를 누르면 그 시도 시군구 **목록**이 펼침(지도는 시도만) | `eligibility_area_period_summary`를 시도로 묶음 | 새 `getNationalAreas` |
| 시군구 목록(누르면 지역 상세) | 같음 | 같음 |
| 낙찰 소식으로 가는 한 줄 | — | 결과 `내 지역 다른 공고` 링크 |

- **`getNationalAreas`** · `GET /v1/analysis/areas?period=&floorRate=&awardMethod=` → `{ sidos: [{ sidoKey, shapeKey, auctionCount, quartile, participantMedian, areas: [...] }], unrestricted: [...], meta }`.
  `제한 없는 공고`(시도 전체·전국)는 시도 줄 `제한 없음`으로 따로(와이어 Region 답 3). 계정 무관 공개 사실이지만 web 읽기가 로그인 쿠키를 동반하므로 `use cache`는 쓰지 않는다(§2.3 캐시).
- **시도 지도 도형:** `@svg-maps/south-korea`(CC BY 4.0, 시도 17, viewBox 524×631 — v-t 시안이 이미 쓴 것)의 path를 web 정적 자산으로 들인다
  (`entities/sido-map/geometry.ts`, 머리 주석에 출처·라이선스). **도형 id ↔ eaT 참가제한지역 시도 코드 대응은 web 상수가 아니라 `core`의 명시 매핑 표**
  가 소유한다: 도형 묶음을 새 `CodeScheme`(소유 `@svg-maps/south-korea`, 버전, 유효기간)으로 등록하고 eaT 참가제한지역 시도 코드 → 도형 코드를
  기존 `core.code_mapping`(유효기간·근거 있는 명시 매핑)에 넣는다. 응답이 `shapeKey`를 싣는다 — 새 매핑 표를 만들지 않고, 체계를 섞지 않음(AGENTS 6),
  새 코드 체계는 CodeScheme 먼저(AGENTS 변경 절차). 매핑 없는 코드는 지도에서 빠지고 목록에는 남는다.
- 그리기: **inline SVG**. ADR 0117은 점그림 결정이라 지도의 근거가 되지 않는다 — 지도 그리는 법(17칸, 초점, 확대·이동 없음, 지도 라이브러리 안 씀)은 P1 새 ADR이 적는다. 탭 정지 하나에서 화살표로 시도 이동(L3 결정),
  `role="group"` + 시도마다 `aria-label`(`경남, 낙찰 공고 1,204건`), 지도 옆 시도 목록이 `표로 보기` 역할. 색은 토큰 클래스 `fill-*`.

## 5.5 오늘 수집 (L3 구조 + 두 칸 나란히)

| 칸 | 자료 | API |
|---|---|---|
| 머리 띠: 수집 상태 `10:05부터 수집 중` / `마지막 수집 N분 전` / 늦음 | 수집 표지 | `intake.status`(§2) |
| `새 공고` 칸 · `개찰 결과` 칸 나란히(kit 결정 3): 줄 `HH:MM 받음`, 결과 줄 `10:00 개찰 · 10:05 받음`, 회차마다 3줄 + `이 회차 N건` | 오늘 수집된 공고·결과(전국) | 새 `listTodayIntake` |
| 지도(시도, 이름표 없음, 높이 420 아래) + 9×2 시도 목록(누르면 칸 거름) + 사분위 범례 | 오늘 시도별 건수 | 같은 응답 `bySido` |
| 바닥 회차 띠: 오늘 회차 막대(07:00 정리 회차는 따로) | `ingest.run` 오늘 줄 | 같은 응답 `runs` |

- **`listTodayIntake`** · `GET /v1/intake/today?kind=notices|results&sido=&cursor=` → `{ day, runs: [{ runId, startedAt, endedAt, count }], bySido, rows, nextCursor, meta }`.
  줄은 회차 묶음 순(최근 회차 먼저). 20줄 + `더 보기`(400은 페이지 하나만 스크롤, L3). 계정 무관 공개 사실.
- 원천: 새 공고 = 열린 공고 snapshot의 `first_visible_at`이 오늘인 줄, 결과 = 회차 요약의 `result_visible_at`이 오늘인 줄(§2.3 — API 역할은
  `ingest.attempt_first_seen`을 못 읽는다). 줄을 회차에 붙이는 것은 **받은 시각(build 활성화) 직전에 끝난 그 갈래의 발행 회차**로(A2 #927 —
  build는 회차 끝 약 10초 뒤에 서서 "시각을 담은 run 구간"에는 걸리지 않는다. 발행 연결 `mart.build.publication_id → ingest.publication.run_id`와
  운영 30일 1,222 build 중 1,217이 같았고, 그 연결은 API 역할 GRANT가 필요해 쓰지 않았다). **회차는 `ingest.run` 실제 기록만**(L3 결정)이고
  07:00 정리 회차(`daily-reconcile`)도 회차로 싣되 `kind: reconcile`로 가른다. 줄마다 `runRowCount`(시도 거름 안 `이 회차 N건`)를 싣는다.
  화면에 보이는 줄은 활성 build에 들어온 것만(§2.3 — run만 끝나고 build 전이면 회차 띠에는 보이고 줄은 아직 없음).
- 즉시 반영: `live-intake`를 쓰되 회차가 끝날 때 한 번에 들어오고, 목록을 내렸거나 초점이 있으면 `새 N건 · 맨 위로` 뒤에서 기다린다. 마지막 회차 줄은 10분 표시.
- 성수기(11-18 08시 800건/24묶음): 회차마다 3줄 + `이 회차 N건`이라 화면 줄 수는 회차 수에 묶인다. 서버는 회차별 상위 3줄 + 건수만 기본으로 보내고
  `이 회차 N건`을 누르면 그 회차 줄을 따로 받는다(`runId=` 입력).
- 인덱스: 두 `*_visible_at` 열에 `(build_id, *_visible_at desc)`를 M0에 넣는다. `ingest.run`은 L1 인덱스를 함께 쓴다.

## 5.6 지역 상세 (참가제한 시군구 하나)

칸 순서(와이어 그대로 + 12-14 결정 8): 머리·요약 → 분포 그림 → 달마다 → 열린 공고 → 학교 표 → 낙찰 업체 → 내 성적(사업장 고르기) → 같은 시도 다른 지역.

| 칸 | 자료 | API |
|---|---|---|
| 머리: `경남 김해시 제한 공고`, 기간(12달/6달 토글), 기준 시각 | — | 아래 셋이 `meta`로 |
| 요약 넷 + 32: `낙찰 값 가운데는 하한선보다 N%p 위`(주인공), 지난 12달 공고·학교, 보통 참여, 하한미달 비율, `함께 연 공고`·`시도 전체를 연 공고` | `eligibility_round`(조건이 붙으면 그 자리에서 셈) | 새 `getAreaSummary` |
| 조건 단추(낙찰 방식·하한율·품목·기초금액 범위) + 겹쳐 보기(내 사업장 넣은 자리) | 조건별 **바꾸면 남는 건수**(한 줄 목록 꼴, §8.6) | `getAreaSummary`의 `facets` |
| 분포 그림(하한선 기준, 막대 누르면 그 구간 공고) | bins | 새 `getAreaDistribution` |
| 달마다 공고 수·낙찰 값 가운데 | 달 줄 | 같은 응답 `months` |
| 지금 열린 공고 | 열린 공고 + 사업장 값 | `listOpenAuctions(eligibilityArea=)` + 값 칸 entity |
| 학교 표(열린 공고 수 열 포함)·낙찰 업체 표(다 받기, 6줄 + 모두 보기) | `eligibility_round` | 새 `listAreaOrganizations`, `listAreaWinners` |
| 내 성적(넣은 사업장만, `business-picker`에 `preferAreaId`) | 성적 장부 | 새 `getMyAreaRecord` |
| 같은 시도 다른 지역 | 시군구 목록 | `getNationalAreas`의 그 시도 |

- 지역 상세 operation은 resource `analysis/areas`(공개 사실: summary·distribution·organizations·winners)와 `me/areas`(내 성적·겹쳐 보기)로 나눈다 —
  공개 사실은 계정과 무관하게 같은 답이고 계정별 자료는 아니다(ADR 0028·0113). 둘 다 web `use cache` 밖(§2.3 캐시). 웹은 공개 칸을 server에서 그리고 내 칸만 client query.
- 50건 미만이면 요약 숫자 `–`, 그림 자리에 공고 표(와이어의 "공고 적음 30건 기준"은 12-14 결정 50건으로 바뀜 — 질문 Q4).
- 예시·시안 시점(11-24 10:40, 김해시)은 시험 fixture 기준으로만 쓴다.

## 5.7 웹·라이브러리

```text
app/(workspace)/analysis/
  layout.tsx                              제목·탭 줄
  (tabs)/page.tsx            _mine/      (내 지역 목록 + 펼침)
  (tabs)/national/page.tsx   _national/  (시도 지도·시군구 목록)
  (tabs)/today/page.tsx      _today/     (두 칸·지도·회차 띠, live-intake)
  areas/[eligibilityAreaId]/page.tsx  _summary/ _distribution/ _months/ _open/ _schools/ _winners/ _record/
  각 화면 loading.tsx · error.tsx · load-*.ts
entities/sido-map/        (도형·지도 부품, 전국·오늘 수집이 씀)
entities/area-figure/     (`가운데 +N%p`·`–` 표기, 세 탭·지역 상세가 씀)
```

| 그림 | 도구 | 까닭 |
|---|---|---|
| 분포(막대 + 하한선 세로줄 + 내 넣은 자리 점), 달마다(막대 + 선) | **ECharts**(ADR 0058), `echarts/core`에서 Bar·Line·Grid·Tooltip·MarkLine만, client 잎 dynamic import | 0058 범위(분포·추이). 쓰지 않는 상태인 `echarts` 의존성은 0117 결정 5대로면 #728에서 지워질 수 있다 — 이 조각에서 다시 쓰므로 지우지 않게 #728과 순서를 맞춘다 |
| 시도 지도 | inline SVG(P1 ADR) | 17칸, 초점·화살표 이동, 확대 없음 |
| 표 | `DataTable` | |
| 조건 판 | `Popover` + `Checkbox` + 남는 건수 | K1·K2 결정 |
| 지역 목록 펼침 | `Collapsible` | |

- 칸 늘리기는 `@container` 질의로(§1.1). 3840 네 칸 배치: 전국 = 지도 | 지역 순위 | 달별 흐름 | 고른 지역 판(폭 조사 `#width` 안).
- `react-leaflet`·`leaflet`은 쓰지 않는다(시군구 실제 모양·배경 지도 없음, 12-14 결정 5) → A3에서 의존성을 지운다(Q2 답).

## 5.8 조각

M1(참가제한지역 mart)은 §4.5, 표·열 정의는 M0(§7.2) 한 마이그레이션에 있다. 계약·서버 조각은 계약 lane에서 차례로(§7.3).

| 조각 | 내용 | owned path | 앞 | 병렬 | 시험 |
|---|---|---|---|---|---|
| M3 시도 도형 매핑 | 도형 `CodeScheme` 등록 + 시도 17줄 `code_mapping` 시드(데이터 마이그레이션) | 시드 마이그레이션 하나(마이그레이션 lane) | M0 | M1과 병렬 | 매핑 없는 코드 빠짐, 체계 섞임 없음, 유효기간 |
| A1 분석 계약·서버 | overview·national·summary·distribution·organizations·winners·my-record, 옛 `getBusinessAreaAnalysis` 걷기 계획 | `packages/contracts/src/api/v1/{analysis/areas,me/areas}*`, `apps/server/src/modules/procurement/**/area-*` | M1, M3 | 계약 lane(R1 뒤) | 계약 check, 통합(50건 union, 정확한 가운데값, 재현 meta), 11월 build EXPLAIN |
| A2 오늘 수집 계약·서버 | `listTodayIntake` | `packages/contracts/src/api/v1/intake/today*`, `apps/server/src/modules/operations/**/intake-today*` | L1, M0 | 계약 lane | 회차 묶음 상위 3줄, build 전 줄 없음 |
| A3 내 지역·전국 화면 | `/analysis`·`/analysis/national`, sido-map entity, `/floor` 지움 + redirect | `apps/web/src/app/(workspace)/analysis/(tabs)/{page,national}**`, `analysis/layout.tsx`, `entities/{sido-map,area-figure}/**`, `app/(workspace)/floor/**`(지움), `next.config.ts`(redirect 한 줄), `apps/web/package.json`(`leaflet`·`react-leaflet` 지움) | A1, S1~S3, K0, **R2**(`next.config.ts` 차례) | A4·A5와 병렬 | 지도 키보드(roving), 4폭 칸 수, 디자인 리뷰 |
| A4 오늘 수집 화면 | `/analysis/today` | `analysis/(tabs)/today/**` | A2, L2, A3(entity) | A5와 병렬 | 회차 들어옴·맨 위로 대기·CLS 0 |
| A5 지역 상세 화면 | `/analysis/areas/[id]` | `analysis/areas/**` | A1, A3(entity), E1(분포 그림) | A4와 병렬 | 50건 `–`, ECharts 지연 로딩, 내 칸만 client, 빈 지역(공고 0) 상태 |
