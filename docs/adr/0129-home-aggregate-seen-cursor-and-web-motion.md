# 0129 — 홈은 계정 사실을 operation 하나로 받고, '확인함'은 workspace의 사람마다 커서 하나로 `app`에 남기며, 계정 값은 공용 응답에 섞지 않고, 움직임·숫자·조사 라이브러리는 각각 한 곳에서 감싼다

- Status: Accepted
- Accepted: 2026-12-20, 사장님 2026-12-17 위임("전부 추천대로", 결제·eaT·큰 운영 쓰기만 예외)과 같은 날 '구현 준비' 승인(조정 세션 전달)
- Date: 2026-12-20
- Supersedes: 없음. [ADR 0121](0121-map-merged-and-intake-shown-by-polling.md) 결정 4(수집 표지 폴링)를 홈 현황판에 그대로 쓰고,
  [ADR 0125](0125-operation-performance-budget-declared-and-checked.md)의 operation 기준과 #1166의 첫 접속 예산에 새 화면을 더한다.
  그림 엔진(ADR 0058·0117)은 이 결정이 바꾸지 않는다 — 상세 분석판이 그 경계를 넘으면 그 구현 issue가 착수 전에 따로 ADR을 낸다.
- 부분 대체: 결정 1의 전국 현황판 읽기(`listTodayIntake`와 그 참가제한지역 거름)와 결정 4의 그 이름은 [ADR 0137](0137-national-board-reads.md)(Proposed)이 새 읽기 둘로 바꾼다.
- 제품 결정: [PDR-0035](../product/decisions/0035-home-results-detail-three-menus.md)(Active)
- 관련 작업: #1170(이 결정), 구현 에픽 #1169
- 관련 결정: [ADR 0113](0113-read-latency-caching-by-layer.md)(Proposed, 공개 사실 port만 서버 재사용), [ADR 0128](0128-replay-values-per-auction-in-score-build.md)
  (공고마다의 재생 값, 장부 `include=replay`), [ADR 0068](0068-bid-display-ledger.md)·[ADR 0071](0071-market-seat-and-auction-amount-assignment.md)(화면에 낸 금액의 장부·배정)
- 승인: PDR-0035의 승인 줄과 같다.

## Context

PDR-0035는 메뉴를 홈·결과·넣을 공고로 바꾸고, 홈을 계정 현황판으로 만든다. 홈 한 화면이 읽는 계정 사실은 다섯 갈래다: 다음 개찰과 오늘 내 개찰,
증거 기간의 실제 낙찰과 eatbid 값이었다면 낙찰(재생), 이번 달 내 개찰 타임라인, 마감 임박 넣을 공고(값 없이 학교·품목·마감), 월별 결과.
여기에 전국 현황판(오늘 새로 올라온 공고·개찰 결과·시도별 수·수집 상태)이 더해진다.

지금 이 사실은 화면마다 따로 있는 operation(`getMyAuctionLedger`·`listMyAuctionLedgerArrivals`·`getMyBidBoard`·`listTodayIntake`·`getIntakeStatus`)에
흩어져 있다. 홈이 이것을 하나씩 부르면 앞 응답(내 사업장·내 지역)을 기다린 뒤 다음 요청이 나가는 폭포가 생기고, 첫 접속 예산(#1166, 본문 완료 3초)을
요청 수와 가장 느린 요청이 함께 잡아먹는다. `getMyBidBoard`는 화면에 낸 금액을 장부와 배정에 쓰는 무거운 GET이라(ADR 0068·0071, 오늘 판 p95 3.4초,
ADR 0113) 홈의 값 없는 마감 목록에 쓸 수 없다.

홈의 상황 ②("마지막으로 확인한 뒤 내 결과가 새로 나옴")는 사용자가 무엇을 언제 확인했는지를 알아야 정할 수 있다. 이것은 사용자가 남긴 상태다(AGENTS 1).
한 사람이 workspace 여럿에 들 수 있다(`app.workspace_membership`은 workspace·principal 쌍이다).

공고 상세의 eatbid 줄은 기준 사업장(내 등록 사업장)의 재생 값이라 계정마다 다르다. 지금 회차 명단 응답은 같은 pod의 모든 요청이 나눠 쓰는 캐시
(`cached-auction-roster-reader.ts`)에서 나온다.

시안은 움직임에 Motion, 숫자 전환에 NumberFlow, 이름 뒤 조사에 es-hangul을 쓰고, 작은 아이콘을 Lucide 선 1.75로 그렸다. web에는 넷 다 없다.
아이콘은 이미 tabler registry(`shared/ui/icons.tsx`)가, 숫자 표기는 `shared/lib/number-format.ts`가 소유한다.

## Decision

1. **홈의 계정 사실은 새 operation 하나(`getMyHome`)로 받고, 전국 현황판은 기존 공개 operation을 쓴다.**
   - `getMyHome`(`GET /api/v1/me/home`, 정확한 path와 schema는 계약 issue가 정한다)은 머리(다음 개찰 시각과 그 시각 공고 수·대표 학교, 오늘 내 개찰,
     증거 기간의 실제 낙찰·eatbid 값이었다면 낙찰·넣은 공고), 이번 달 내 개찰 타임라인, 마감 임박 넣을 공고, eatbid 값이었다면 낙찰된 공고,
     월별 결과, 상황(①②③)과 새로 나온 결과, 현황판이 쓸 내 참가제한지역 id를 한 응답에 싣는다.
   - 기간과 셈 범위는 PDR-0035 결정 3·6이 정하고 서버가 계산해 응답에 기간을 함께 싣는다. 화면은 기간을 셈하지 않는다. 지표마다 표본 수, 재생 build,
     계산 판, 산출 시각을 싣는다(AGENTS 7, ADR 0128의 `basis`와 같은 꼴).
   - 결과 화면의 기간 집계와 홈의 증거 숫자는 같은 서버 함수로 센다. 함수의 주인은 결과 기간 집계 issue이고 홈 집계는 그것을 부른다.
   - 마감 임박 넣을 공고는 값 없이 넣을 공고와 같은 대상 정의(내 사업장이 넣을 수 있는 마감 전 공고)로 읽는다. 금액을 싣지 않으므로 ADR 0068·0071의
     장부·배정 쓰기 대상이 아니다. 홈에 값을 보이게 되면 그때 `getMyBidBoard`와 같은 use case를 거친다.
   - 응답의 칸마다 `{ kind }` union을 둔다. 한 칸의 원천이 비었거나 기준이 안 되면 그 칸만 빈 상태이고 나머지 칸은 그대로 보인다. 요청 자체의
     실패(인증·권한·서버 오류)는 지금처럼 Problem 하나다.
   - eatbid 값이었다면은 ADR 0128의 재생 값(공고 줄)과 같은 build에서 읽는다.
   - 전국 현황판은 `listTodayIntake`(갈래마다 한 번)와 `getIntakeStatus`를 그대로 쓴다. `listTodayIntake`는 계정과 상관없는 eaT 공개 사실이라
     재사용을 더한다면 활성 build를 키로 하는 공개 사실 port에 둘 수 있다(ADR 0113 결정 3). `getIntakeStatus`는 서버 캐시를 두지 않는다(ADR 0121 결정 6).
   - 현황판의 내 지역 보기는 `listTodayIntake`에 참가제한지역 거름을 opt-in query로 더한다. 거름 목록은 화면이 `getMyHome`의 내 참가제한지역 id로 보내므로
     응답은 공개 사실로 남는다. 줄과 시도별 수는 지금처럼 공고지역 시도이고, 거름과 지도의 `내 지역` 표지는 참가제한지역이다. 두 체계를 같은 이름으로
     섞지 않고 지도 범례에 기준을 적는다(AGENTS 6).
   - 기존 응답에 key를 더해야 하면 opt-in query(`include=`)로만 더한다. 옛 web이 모르는 key를 받으면 응답 검증에서 깨진다.
   - 성능 등급은 `getMyHome`이 `analysis`(ADR 0125)다. 등급을 넘으면 칸을 나누기 전에 읽기 계획부터 고친다.
2. **'확인함'은 workspace의 사람(workspace·principal 쌍)마다 커서 하나로 `app`에 남긴다.**
   - 새 표 `app.result_seen_cursor`(workspace·principal 쌍에 한 줄, `seen_through` 시각, `updated_at`)를 Drizzle 마이그레이션으로 만든다. 마이그레이션과
     `domain-and-data.md` 갱신은 같은 변경에서 한다. 사용자가 남기는 다른 상태처럼 `account` 모듈이 소유하고, 홈 집계는 그 port로 읽는다.
   - 쓰기는 명령 operation 하나(`markMyResultsSeen`, 등급 `write`)다. 요청의 `seenThrough`는 브라우저 시각이 아니라 `getMyHome`이 준 "보인 새 결과 중 가장
     늦은 발행 시각"이다 — 홈을 읽은 뒤 들어온 결과가 보이지도 않은 채 확인 처리되지 않게 한다. 서버는 커서를 뒤로 돌리지 않으며(더 큰 시각이 남는다)
     주입된 Clock의 지금보다 앞으로 가지 않게 자른다. 화면은 상황 ②를 보인 뒤에 이 명령을 보낸다.
   - '결과가 나온 시각'은 우리 수집이 그 결과를 발행한 시각이다(ADR 0121의 수집 표지). eaT가 명단을 올린 시각이 아니다.
   - 상황 판정은 서버가 `getMyHome` 안에서 한다: 커서보다 늦게 나온 내 결과가 있으면 ②, 아니면 오늘 내 개찰이 있으면 ①, 없으면 ③.
   - 키가 workspace·principal 쌍인 까닭: 확인은 사람의 행위이고 결과는 workspace의 것이다. 사람 단위로만 두면 한 workspace 홈을 본 것이 다른 workspace의
     결과까지 확인한 것이 된다. workspace 단위로만 두면 같은 workspace의 다른 구성원이 본 결과가 내게서 사라진다.
3. **계정마다 다른 값은 공용 응답에 싣지 않는다.** 공고 상세의 eatbid 줄(기준 사업장의 재생 값)은 `/me` 쪽 operation(새 operation이나 장부 `include=replay`의
   좁힌 읽기)으로 받는다. 회차 명단 operation과 그 캐시는 지금처럼 로그인한 사람이면 같은 값을 받는 공유 사실로 남긴다.
4. **현황판과 홈의 새로 고침은 ADR 0121 결정 4의 수집 표지 폴링을 그대로 쓴다.**
   - 화면이 보이는 동안 30초마다 `getIntakeStatus` 하나를 읽고, 활성 build가 바뀌면 바뀐 갈래만 다시 읽는다(현황판은 `listTodayIntake`, 내 결과는
     `getMyHome`). 처음에는 바뀐 줄만 주는 `listMyAuctionLedgerArrivals`도 함께 부르기로 했으나 부르는 화면이 없어 #1360에서 지웠다. SSE·WebSocket은 쓰지 않는다.
   - 새 줄은 판 높이를 바꾸지 않고 위에서 들어온다. 보고 있는 목록을 밀지 않는다(PDR-0032 결정 5).
   - `다음 개찰까지`의 줄어듦은 서버가 준 다음 개찰 시각과 주입된 Clock으로 화면이 센다. 서버를 다시 부르지 않는다.
5. **web 의존성은 `motion`·`@number-flow/react`·`es-hangul` 셋을 더하고 `lucide-react`는 더하지 않는다.** 라이브러리마다 감싸는 곳은 하나다.
   - `motion`(`motion/react`)은 `LazyMotion` + `m` 부품으로 쓰고, 기능 묶음은 필요한 만큼만 싣는다(`domAnimation`, 목록 줄의 layout 움직임이 필요하면
     `domMax`). provider는 `shared/ui` 한 곳이 소유하고 홈·결과·상세의 layout만 그것을 올린다 — 셸이나 루트에 올려 모든 화면에 싣지 않는다.
     움직임 줄이기 설정은 Motion 기본값(따르지 않음)에 맡기고 속성으로 쓰지 않는다(사장님 2026-12-12 결정, `reduced-motion-branch` 검사).
     움직임은 transform과 opacity만 쓰고 자리 크기를 바꾸지 않는다. 계속 도는 움직임(오로라, 월별 결과 자동 이동)은 멈춤 단추를 따른다(WCAG 2.2.2).
   - `@number-flow/react`는 `shared/ui`의 숫자 부품 하나가 감싼다(고정 폭 숫자, `ko-KR`). 표기 옵션(자릿수·소수·단위)은 `shared/lib/number-format.ts`에서
     받아 숫자 표기의 주인을 하나로 둔다. 화면이 직접 import하지 않는다.
   - `es-hangul`은 `shared/lib`의 조사 helper 하나만 import한다. 업체·학교·기관 이름 뒤 조사는 모두 이 helper로 붙이고 받침을 손으로 가리지 않는다.
   - 작은 아이콘은 지금 tabler registry에서 선 굵기 1.75로 맞추고, 시안의 Lucide 모양과 다르거나 tabler에 없는 그림만 같은 registry에 Lucide SVG(ISC)로
     더한다. 아이콘 라이브러리가 둘이면 registry가 둘이 되고 web 아이콘 규칙(`@/shared/ui/icons` 하나)이 깨진다.
   - 3D 그림(어디에 쓰는지는 PDR-0035 결정 2)은 Microsoft Fluent Emoji 3D(MIT)를 `apps/web/public/states/`에 지금 상태 그림과 같은 출처·같은 LICENSE로 둔다. 장식 그림이라
     대체 글이 없다.
   - 첫 화면 JS가 얼마나 늘었는지 PR이 숫자로 남긴다. Next build 출력이 route별 크기를 주지 않으면 첫 접속 harness가 잰 JS 전송량으로 잰다.
6. **화면 주소는 `app/` file-system이 소유한다(AGENTS 19).** 새 route는 `/home`이고, 로그인 뒤 첫 화면·로고·계정 주인 첫 화면이 그곳을 연다. 걷는 화면은
   영구 redirect로 옛 북마크를 살린다: `/review` → `/results`(사업장 query는 새 이름으로 바꿔 이어 받고 기간 query는 버린다), `/analysis?r=` → 그 지역 상세,
   그 밖의 `/analysis`·`/analysis/today`·`/analysis/national` → `/home`. `/analysis/areas/[id]`와 `/results/others`는 남는다. 옛 주소를 만드는 화면 안 링크는
   redirect에 기대지 않고 새 주소로 바꾼다. 메뉴 전환은 세 화면이 모두 병합된 뒤 한 변경에서 한다. 그 전까지 `/home`은 주소로만 열리고 메뉴에 없다.
7. **새 화면 셋은 첫 접속 예산을 지킨 뒤 메뉴에 오른다.** #1166의 첫 접속 harness(합성 운영 규모 DB, 사업장 10곳, 화면마다 갓 만든 브라우저 문맥)와
   화면 검사(커서·흔들림·누를 때 멈춤)에 `/home`·`/results`·`/auctions/[id]`를 넣는다. 본문 완료(HTML·뼈대 걷힘·마지막 `/api` 응답·LCP 중 늦은 것)
   예산은 화면마다 3,000ms다. 새 operation은 ADR 0125 선언 없이 CI를 지나지 못한다.

## Consequences

- 홈 첫 접속의 계정 요청은 `getMyHome` 하나이고, 공개 요청은 `getIntakeStatus`와 `listTodayIntake`(갈래마다)다. 내 지역 거름은 `getMyHome`의 응답을
  기다리지 않는 전국 보기가 먼저 그려진 뒤에만 이어진다.
- `getMyHome`은 여러 원천을 읽으므로 SQL 수와 읽는 행이 `analysis` 등급 안에 드는지 PR마다 확인한다(ADR 0125 결정 3).
- `app`에 표 하나가 늘고 workspace의 사람마다 한 줄이다. 지우는 작업이 필요 없다.
- web 의존성이 셋 늘고, 셋 다 감싸는 곳이 하나라 바꾸거나 걷을 때 한 파일만 고친다.
- 상세 eatbid 줄은 명단 공개 직후 재생 build가 들어오기 전(업체당 1~8분, ADR 0128)에는 없고, 수집 표지 폴링으로 나타난다.
- 메뉴 전환 전에는 `/results`가 새 결과로 바뀌어도 `성적` 메뉴가 남는다. 그 사이 두 화면이 같은 달을 셀 수 있으므로 결과 화면 issue가 먼저 끝나면
  메뉴 전환 issue를 바로 잇는다.

## Rejected alternatives

- **홈이 기존 operation을 하나씩 부르기**: 앞 응답을 기다리는 폭포가 생기고, 마감 목록에 `getMyBidBoard`를 쓰면 금액 장부·배정 쓰기와 p95 3.4초가 첫 화면에 실린다.
- **공개 사실까지 `getMyHome` 한 응답에 넣기**: 계정 응답은 서버 재사용을 할 수 없어(ADR 0113 결정 3) 전국 현황판을 사람마다 다시 계산하게 된다.
- **회차 명단 응답에 기준 사업장 재생 값을 opt-in으로 싣기**: 명단은 pod 하나가 모든 요청에 나눠 주는 캐시라, 계정 값을 넣으면 다른 사람이 그 값을 받는다.
- **Next Route Handler에서 모으기**: web이 소유하는 `/api` 처리기는 AGENTS 19가 막는다. 모으는 일은 Nest 서버의 use case가 한다.
- **'확인함'을 공고(회차)마다 한 줄로 남기기**: 시안에는 결과 카드를 하나씩 여는 동작이 없다. 줄만 늘고 판정에 쓰는 것은 마지막 확인 시각 하나다.
- **'확인함'을 사람 단위로만 두기**: 한 사람이 든 다른 workspace의 결과까지 확인한 것이 된다.
- **브라우저 저장소에 두기**: 사용자가 남긴 상태의 권위는 `app` 하나다(AGENTS 1). 다른 PC에서 열면 같은 결과가 다시 새로 나온 것으로 보인다.
- **'확인함'을 남기지 않고 결과가 나온 지 N분 안이면 ②로 보기**: N분이 지난 뒤 처음 연 사람에게는 처음 보는 결과도 ②가 아니다.
- **SSE·WebSocket으로 현황판 밀어주기**: ADR 0121 결정 4가 기각한 그대로다. 수집이 회차 단위라 30초 폴링보다 빨라질 것이 없다.
- **`lucide-react` 더하기**: registry가 둘이 된다. tabler에도 같은 굵기의 선 아이콘이 있고, 모양이 다른 몇 개만 SVG로 더하면 된다.
- **CSS만으로 움직이기**: 목록 줄의 들어옴·나감, 명단 전환, 숫자 돌기를 자리 흔들림 없이 맞추기 어렵고, 사장님이 Motion을 골랐다.

## Reversal conditions

- `getMyHome`이 `analysis` 등급을 지키지 못하고 읽기 계획을 고쳐도 넘으면 칸을 둘로 나누는 것을 본다(공개 사실은 이미 따로다).
- 사장님이 결과 카드를 하나씩 여는 동작을 다시 원하면 회차 단위 표를 새 ADR로 정한다.
- 홈에 금액을 보이게 되면 마감 목록을 ADR 0068·0071의 장부·배정 경로로 옮기고 첫 접속 예산을 다시 잰다.
- 첫 화면 JS가 세 라이브러리로 첫 접속 예산을 넘기면 움직임을 홈 머리와 현황판으로 좁힌다.
