# 0131 — 서버 기능을 폴더 하나에 모으고, 그 기능의 Nest 배선도 그 폴더가 소유한다

- Status: Accepted
- Date: 2026-12-23
- Supersedes: [ADR 0045](0045-server-module-presentation-seam.md)의 기각 대안 "모듈 안 슬라이스로 재편" 한 항목. 0045의 결정 1~7(presenter,
  공용 wire 도우미, 행 값 도우미, 기술 장식자, 모듈 공통 실패, 경계 숫자, use case 파일)은 그대로다.
- 보충: [ADR 0016](0016-nest-effect-application-boundary.md)의 계층 방향, [ADR 0075](0075-web-work-and-kind-folders-checked-by-import-graph.md)의 줄어들기만 하는 옛 파일 목록.
- 관련 작업: #1255

## Context

**서버는 기능 하나를 고치거나 지울 때 계층 폴더 네 곳과 배선 파일 세 개를 함께 고쳐야 한다.** 화면 코드는 일 폴더 하나를 지우면 기능이
지워지는데(ADR 0075), 서버는 계층마다 파일이 한 줄로 늘어서 있어 어떤 파일이 한 기능인지 이름으로만 알 수 있다. 2026-12-23
`main`(4b25eae91)에서 잰 값은 이렇다.

| 잰 것 | 값 |
| --- | --- |
| `modules/procurement`의 운영 파일 | 315개(모듈 조립 파일 제외). 계층 폴더 넷에 평평하게 있다 |
| 기능 하나의 전용 파일이 흩어진 폴더 | 기능 27묶음 가운데 23묶음이 2~4곳 |
| 최근 30일에 procurement 운영 코드를 고친 커밋 | 115개. 그중 49개가 폴더 세 곳 이상을 고쳤다 |
| 같은 115개가 함께 고친 배선 파일 | `procurement.module.ts` 34개, `database.module.ts` 26개, `database.tokens.ts` 26개, `app.module.ts` 9개 |
| `DatabaseModule`에 등록된 adapter를 가진 기능을 지울 때 고칠 바깥 운영 파일 | 3개 이상: `procurement.module.ts`, `database.module.ts`, `database.tokens.ts` |

파일을 기능 폴더로 옮기기만 해서는 마지막 행이 3에서 줄지 않는다. 원인은 배선이다. `platform/database/database.module.ts`(774줄)가 모든 모듈의
Drizzle adapter를 import해 등록한다. 기반 계층인 platform이 기능을 아는 거꾸로 된 의존이라, 기능을 더하거나 지울 때마다 이 파일을 고친다.

`value-check.module.ts`는 이미 다르게 되어 있다. 자기만 쓰는 저장소 adapter를 모듈 안에서 직접 만들고, 다른 기능과 함께 쓰는 성적 reader만 전역 토큰으로
받는다. 그 기능을 지울 때 고칠 바깥 운영 파일은 `procurement.module.ts` 하나다.

**ADR 0045가 슬라이스를 기각한 까닭은 이 결정에 해당하지 않는다.** 0045는 "port/adapter 분리가 값을 하고 테스트 263개가 그 이음매를 쓴다"를
이유로 들었다. 기능 폴더와 port/adapter 분리를 둘 중 하나로 본 것이다. 기능 폴더 **안에** 계층을 두면 둘 다 가진다. 이음매를 쓰는 시험은 지금
procurement 단위 시험 80개 파일 534건으로 늘었고, 모두 port를 대역으로 바꿔 use case를 직접 만들거나 adapter를 직접 부른다. 폴더를 옮기면
이 시험들은 import 경로만 바뀐다. 파일 위치(`import.meta.dir`)로 표본을 읽는 시험 둘은 그 경로도 바뀐다.

**계층 방향 검사는 CI에서 돌지 않는다.** `apps/server/tools/check-architecture.ts`는 `pnpm --filter @eatbid/server architecture:check`로만 실행되고 CI는
루트의 `pnpm architecture:check`만 부른다. 직접 돌리면 위반 47건이 나온다. 모듈 사이 내부 import가 37건, 순환이 10건(모두 procurement 안)이다.

## Decision

1. **기능 폴더 안에 계층을 둔다.** 기능은 함께 지울 수 있는 endpoint 묶음이다.

   ```text
   modules/procurement/
   ├─ procurement.module.ts        # 기능 모듈의 imports 목록만 남는다
   ├─ auction-item-cells/          # 기능 폴더. 지우면 기능이 지워진다
   │  ├─ auction-item-cells.module.ts
   │  ├─ application/  infrastructure/drizzle/  presentation/http/   # 있는 계층만 만든다
   │  └─ (단위 시험은 파일 옆, 이 기능만 보는 통합 시험은 testing/)
   └─ shared/
      └─ auction-ledger/           # 두 기능 이상이 쓰는 개념. 안은 기능 폴더와 같은 계층이다
   ```

   계층 방향, presenter, port 이름은 ADR 0016·0045 그대로다. 기능이 하나뿐인 모듈(`reference`)은 모듈 폴더가 곧 기능 폴더다.

2. **기능 모듈이 자기 controller, use case와 자기만 쓰는 adapter를 등록한다.** `DatabaseModule`은 연결 수명주기, readiness, transaction
   둘(`UNIT_OF_WORK`, `READ_SNAPSHOT`)만 소유하고 query builder 토큰 `DATABASE`를 내보낸다. 연결을 닫는 `$client`는 타입에서 뺀다. **`DATABASE`는
   `*.module.ts`만 import할 수 있고 검사가 막는다.** controller와 use case가 query builder에 닿지 못한다는 ADR 0016의 규칙은 이 검사로 지킨다. 토큰과
   검사는 토큰을 처음 만드는 시범 이동 PR에 함께 들어간다. Nest 공식 문서가 권하는 모양과 같다. 연결은 전역 모듈이 갖고, 저장소는 쓰는 기능 모듈이
   등록한다(`TypeOrmModule.forFeature`).

3. **DI 토큰은 필요할 때만 둔다.** 기능 안에서만 쓰는 adapter는 module factory에서 바로 만든다. e2e가 대역으로 바꾸는 port(procurement에서 지금 11개)는
   토큰을 남기고 port 파일 옆에 둔다. 대역은 지금 `create-app.ts` → `app.module.ts` → `DatabaseModule`로만 들어가므로, 기능 모듈이 그 토큰을 직접 등록하면
   대역이 조용히 무시된다. 그래서 대역이 있는 port를 처음 옮기는 PR에서 `AppModule.forRuntime`이 토큰별 대역 목록 하나를 전역으로 내보내고(운영에서는 빈
   목록) 기능 모듈의 factory가 그 목록을 먼저 보게 한다. 그러면 `create-app.ts`와 `app.module.ts`도 기능 이름을 몰라도 된다. 시범 기능에는 대역이 없다.

4. **함께 쓰는 코드는 `shared/<개념>/`에 두고, 쓰는 기능이 둘 이상일 때만 만든다.** provider가 필요하면 개념마다 모듈을 두어 export한다. 모든 공용
   코드를 모은 `SharedModule`은 만들지 않는다. **값을 기억하는 adapter(`Cached…`)는 `shared` 모듈 하나만 등록한다.** 기능마다 등록하면 캐시가 나뉜다. 함께
   쓰는 adapter는 그 개념의 `shared` 모듈을 만들 때까지 `DatabaseModule`에 남는다. 업무 뜻이 없는 도우미(행 값 변환, mart build 계보, KST 날짜)를 모듈
   둘 이상이 쓰면 `platform/`이나 `packages/domain`이 갖는다. 모양만 비슷한 코드 두 벌은 함께 고치지 않으면 틀리는 사이가 아닌 한 합치지 않는다(FF-K2).

5. **import 방향은 기능 → `shared` → `platform`이다.** 기능끼리 import하지 않고, `shared`는 기능을 import하지 않고, `platform`은 `modules`를 import하지
   않는다. 다른 모듈의 내부를 import하지 않는 규칙은 그대로다. 조립 파일(`main.ts`, `app.module.ts`, `bootstrap/`, `<모듈>/<모듈>.module.ts`)을
   import할 수 있는 것은 조립 파일뿐이다. 다만 `*.module.ts`는 다른 모듈이 export한 provider(이용권 판정 등)를 받으려고 그 모듈의 `<모듈>.module.ts`를
   import할 수 있다. 옮기는 동안에는 이렇게 한다.
   - 기능 폴더와 `shared`는 아직 옮기지 않은 파일을 쓸 수 있다. 옮기지 않은 파일도 `shared`를 쓸 수 있다.
   - 자기 `*.module.ts`가 있는 기능 폴더는 다 옮긴 것으로 보고, 조립 파일(`procurement.module.ts`)과 시험만 import한다.
   - `*.module.ts`가 아직 없는 기능 폴더는 옮기는 중이라, 옮기지 않은 파일도 쓸 수 있다. 덜 옮긴 기능에 파일을 더할 때 나머지까지 함께 옮기지 않아도 된다.
   - 지금 `platform`이 `modules`를 import하는 곳은 `database.module.ts`, `auth.module.ts`, `dev-login-seed.ts` 셋이다. 뒤의 둘은 `account`를 옮기는 issue에서
     다루고 그때까지 옛 import 목록에 둔다.

6. **시험은 기능을 따라간다.** 단위 시험은 옮긴 파일 옆에 그대로 둔다. 한 기능만 보는 통합 시험은 기능 폴더의 `testing/`으로 옮기고, 여러 기능을
   함께 띄우는 시험은 `src/testing`에 남긴다. 옮길 때 단언, fixture와 SQL은 바꾸지 않는다. 운영 파일은 `testing/`과 `__fixtures__/`를 import하지 않는다.

7. **쓰던 화면이 사라진 endpoint는 옮기지 않는다.** 되살릴지 지울지를 사장님이 먼저 정한다. ADR 0075가 걷을 화면을 옮기지 않은 것과 같다. 화면을 만드는
   중이라 아직 부르는 코드가 없는 endpoint는 옮긴다.

8. **한 번에 기능 하나씩, 동작을 바꾸지 않고 옮긴다.** PR 본문에 "그 폴더를 지우면 고칠 바깥 파일 수"를 옮기기 전과 뒤로 나란히 적는다. 공개 계약,
   OpenAPI 산출물과 화면은 별도 배포 단위의 약속이라 따로 센다.

9. **새 파일의 자리와 import 방향은 홈 서버 작업이 끝난 뒤 강제한다.** #1241, #1242, #1243이 병합되기 전에는 새 파일을 옛 자리에 만들어도 된다. 그 뒤
   다음을 켠다. 새 운영 파일은 기능 폴더나 `shared/`에만 만든다. 결정 5의 import를 막는다. `check-architecture.ts`를 CI가 부르는 `run-checks.mjs`에 잇는다. 옛
   파일과 지금 있는 위반은 줄어들기만 하는 목록에 적는다. 서버와 dataplane 코드를 바꾼 PR은 본문에 서버 구조 리뷰를 적는다(`REVIEW.md`).

10. **dataplane 파일은 옮기지 않는다.** 이미 단계(`ingest`, `source`, `pipeline`, `core`, `mart`)와 기능(`learned_pick`, `value_check`, `monitoring`)으로
    나뉘어 있다. 같은 질문으로 재면 최근 30일 커밋 39개 중 22개가 폴더 하나만 고쳤고, `value_check`를 지울 때 고칠 바깥 파일은 `composition.py`와
    `cli/main.py` 둘이다. 어긋난 곳은 거꾸로 된 import 네 갈래(`ingest`→`pipeline` 2, `failures`→`pipeline` 1, `source`→`ingest` 2,
    `learned_pick`→`pipeline` 1개 파일)와 1,468줄짜리 `composition.py`다. 그 파일을 고치는 issue에서 함께 다룬다.

### procurement 기능 폴더 목록

"전용"은 그 기능의 endpoint에서만 닿는 운영 파일이다. "바깥"은 지금 그 전용 파일을 지울 때 고칠 바깥 운영 파일 수이고, 다른 기능과 함께 쓰는 adapter의
배선은 세지 않는다.

| 기능 폴더 | endpoint | 전용 | 바깥 |
| --- | --- | --- | --- |
| `open-auctions` | listOpen, summarizeOpen, find | 9 | 3 |
| `auction-item-cells` | getAuctionItemCells | 5 | 3 |
| `auction-roster` | 공고 명단 | 3 | 1 |
| `auction-bid-position` | 공고 하나의 추천 금액 | 1 | 1 |
| `auction-detail` | getMyAuctionBidValues, getMyAuctionOutcome | 4 | 1 |
| `auction-past-values` | getMyAuctionModelValues, getMyAuctionReplayValues | 9 | 3 |
| `bid-board` | getMyBidBoard, getMyBidBoardFacets, listMyBidBoardArrivals | 12 | 5 |
| `business-bid-value` | getMyBusinessBidValue(확장) | 1 | 1 |
| `business-eat-observation` | recordMyBusinessEatObservation(확장) | 5 | 3 |
| `my-bid-observations` | findMyBidObservations | 6 | 3 |
| `home` | getMyHome | 7 | 1 |
| `result` | getMyAuctionLedger, getMyResultPeriods, listMyAreaAwards | 9 | 3 |
| `auction-ledger` | getBusinessAuctionLedger, getOrganizationAuctionLedger | 1 | 1 |
| `analysis` | findTimeSeries, findHistory, findDistribution, findConditionOptions | 17 | 3 |
| `area-market` | getNationalAreas, getAreaSummary 등 7개 | 4 | 1 |
| `award-points` | listAreaAwardPoints, listNationalAwardPoints | 6 | 3 |
| `organization-detail` | getOrganizationProfile, listOrganizationAwardPoints, listOrganizationBidders | 7 | 3 |
| `firm-detail` | getFirmProfile, listFirmBids, searchFirms | 1 | 1 |
| `head-search` | 머리 찾기 | 7 | 3 |
| `eligibility-area` | listEligibilityAreas, previewRegionCoverage | 3 | 1 |
| `operator-firm` | searchOperatorFirms, 최근 업체 둘, getOperatorFirmLedger | 5 | 1 |
| `operator-business-area` | 운영자 사업장 지역 셋 | 4 | 2 |
| `value-check` | 확인 대상 셋, getValueCheckScore | 9 | 1 |

홈 서버 작업이 더한 operation의 자리는 이렇다. 강제 검사를 켜기 전에 병합돼 `result-auctions`를 뺀 나머지 파일은 옛 자리에 있고 옛 위반 목록에 적혀
있다. 옮길 때 아래 폴더로 간다.

| 기능 폴더 | operation | 까닭 |
| --- | --- | --- |
| `winner-ranking` | getMyWinnerRanking (#1242) | 홈과 결과가 함께 부른다. `home`이나 `result`에 넣으면 한 화면의 기능을 지울 때 다른 화면이 쓰는 endpoint까지 지워진다 |
| `value-method-wins` | getMyValueMethodWins (#1241) | 홈, 결과, 넣을 공고, 공고 상세가 함께 부른다 |
| `modules/operations`의 `intake-today` | listTodayIntake에 더하는 전국 결과·품목 수(#1243) | 계정과 상관없이 수집 원장을 읽는 사실이라 procurement가 아니라 operations의 기능이다 |
| `modules/operations`의 `intake-openings` | getIntakeOpenings, 시도별 개찰 예정 공고 수 (#1243) | 새 operation이라 자기 폴더를 갖는다 |
| `modules/operations/national-board` | getIntakeRegionCounts, listIntakeFeed (#1182) | 처음부터 기능 폴더에 만들었다. 오늘 줄을 고르는 SQL 조각은 `intake-today`의 옛 파일에서 가져다 쓴다 |
| `result-auctions` | listMyResultAuctions (#1244) | 처음부터 기능 폴더에 만들었다. `MyResultTallyReader`를 주입받으므로 배선은 `shared/result-tally`가 생긴 뒤 이 폴더로 옮긴다 |
| `panel-notice` | getMyPanelNotice (#1389) | 처음부터 기능 폴더에 만들었다. 결과·명단·다시 계산한 값·개찰 전 값을 사이트와 같은 use case에 묻는데 넷의 provider가 아직 procurement 모듈에만 있다. 넷이 `shared` 모듈로 옮겨 가면 배선도 이 폴더로 옮긴다 |
| `value-receipt` | receiveMyAuctionValues (#1434) | 처음부터 기능 폴더에 만들었다. 받은 값과 보이는 값이 같으려면 값 조회와 같은 계산에 물어야 하는데 그 provider가 아직 procurement 모듈에만 있다. `DecideLearnedPick`과 `DecideAccountValues`가 `shared` 모듈로 옮겨 가면 배선도 이 폴더로 옮긴다 |

Web과 확장에 부르는 코드가 없는 endpoint는 16개다(계약 객체 이름으로 찾은 결과, 시험과 fixture 제외). 그중 넷은 새 화면이 쓸 것이라 위 표대로 옮긴다.
`home`의 getMyHome과 `result`의 getMyResultPeriods는 홈 재설계가, `auction-past-values`의 getMyAuctionModelValues와 getMyAuctionReplayValues는 공고 상세
펼침판(#1181)이 쓴다. 나머지 12개가 결정 7에 해당한다.

| 묶음 | endpoint | 전용 | 화면이 사라진 때 |
| --- | --- | --- | --- |
| `floor-line` | 4 | 13 | 2026-12-16 #928이 `/floor`를 걷었다 |
| `bid-review` | 1 | 8 | 2026-12-08 #311이 성적 화면을 공고 장부 위에 새로 지었다 |
| `area-analysis` | 1 | 4 | 2026-12-16 #928 |
| `operator-number-link` | 5 | 5 | 처음부터 화면이 없는 운영 명령이다(#399). 같은 사업자번호를 여러 계정이 등록했을 때 값을 받을 계정을 정한다. #473부터 값 판정이 읽지 않고, ADR 0089가 다시 막을 때의 설계로 남겼다 |
| getMyOrganizationRecord | 1 | `organization-detail`에 포함 | 화면이 붙은 적이 없다 |

두 기능 이상이 쓰는 파일은 154개이고 개념으로 묶으면 `shared/value`(값 고르기와 표시 장부, 62), `shared/area`(24), `shared/auction-ledger`(18),
`shared/firm`(15), `shared/auction`(11), `shared/open-auction`(9), `shared/organization`(3)이다. 남은 12개는 `platform/`이나 `packages/domain`으로 갈
도우미다. 값 계산 안의 순환 때문에 실제보다 넓게 잡힌 수라서, 한 기능만 쓰는 파일은 옮길 때 import를 보고 그 기능으로 내린다.

**`shared/value` 62개를 폴더 하나에 평평하게 옮기지 않는다.** `shared/value`는 이 문서에서 부르는 묶음 이름이다. 옮길 때는 값 방식(시장 자리, 아침 습관, 학습 모델,
구간)마다, 그리고 방식 고르기와 표시 장부를 각각 `shared/<개념>` 폴더와 모듈로 나눈다. 폴더 이름과 나누는 선은 옮기는 issue가 import 방향을 보고 정한다.

### `procurement.module.ts`를 나누는 차례

adapter 토큰은 전역 `DatabaseModule`에 있어 어느 기능 모듈에서나 주입받을 수 있다. 차례를 정하는 것은 `procurement.module.ts`에만 등록돼 있고 기능 둘
이상이 주입받는 provider다. 자식 모듈은 부모의 provider를 받지 못하므로, 이 provider를 `shared` 모듈로 먼저 옮겨 export해야 그것을 쓰는 기능을 옮길 수
있다. controller와 module의 주입 관계를 따라가 뽑으면 10개다.

| 먼저 만들 `shared` 모듈 | export할 provider | 그 뒤 옮길 수 있는 기능 |
| --- | --- | --- |
| 필요 없음 | | `auction-item-cells`, `my-bid-observations`, `award-points`, `open-auctions`, `area-market`, `analysis`, `eligibility-area`, `business-eat-observation`, `operator-business-area`, `value-check`, `auction-past-values` |
| `shared/auction-roster` | 캐시한 명단 reader | `auction-roster` |
| `shared/firm` | `SearchFirms` | `firm-detail`, `head-search` |
| `shared/auction-ledger` | 캐시한 장부 reader, `GetAuctionLedger` | `auction-ledger`, `organization-detail` |
| `shared/value` 묶음(개념마다 모듈) | `DecideMarketPick`, `DecideMorningHabitPick`, `DecideLearnedPick`, `DecideFirmValueModels`, `QuietBidDisplayLedger` | `auction-bid-position`, `business-bid-value`, `operator-firm`, `bid-board`. `auction-detail`은 `shared/auction-roster`도 필요하다 |
| `shared/result-tally` | `MyResultTallyReader` | `home`, `result`, `winner-ranking`, `value-method-wins`, `result-auctions`의 배선 |

- **`account-sql.ts`를 먼저 `platform/database/`로 옮긴다.** 모듈 사이 내부 import 41건 가운데 27건이 이 파일을 가리킨다. 행 값과 driver 오류를 읽는 도우미라
  결정 4에 따라 platform의 것이다. 옛 위반 목록은 파일 경로로 적으므로, 이 import를 가진 파일은 그대로 옮겨도 새 위반이 된다. `award-points`, `area-market`,
  `operator-business-area`, `value-check`가 여기에 걸린다.
- **다른 모듈과 함께 쓰는 자리가 둘에 더 있다.** `operator-business-area`는 `account/operator-task.module.ts`가 이 기능의 use case를 import하고 이 기능의
  adapter가 `account`의 `registered-business-queries.ts`를 import하므로 `account`를 옮길 때 함께 옮긴다. `area-market`은 `operations`가 쓰는
  `SIDO_SHAPE_SCHEME`을 먼저 떼어 낸다. `operations`는 `eligibility-area-sql.ts`와 `organization-label-sql.ts`도 import하므로 이 둘을 옮기는 PR이 자리를 함께
  정한다.
- 첫 행의 나머지 기능은 서로 상관없이 옮길 수 있다. `analysis`가 floor-line과 함께 쓰는 `analysis-axes`는 floor-line을 어떻게 할지 정할 때까지 옛 자리에 둔다.
- 기동 때 구간 집계를 미리 읽는 `WarmSegmentParticipation`은 `DecideFirmValueModels`와 같은 `SEGMENT_MARKET_READER`(캐시)를 써야 하므로 그 reader를 등록하는
  `shared` 모듈에 함께 둔다. 값 계산 안의 순환도 이때 푼다.
- `bid-board`와 `operator-firm`은 자기만 쓰는 port에 e2e 대역이 있어 결정 3의 대역 목록이 먼저 필요하다.
- `organization-detail`이 `shared/auction-ledger`를 기다리는 까닭은 부르는 화면이 없는 getMyOrganizationRecord 하나다. 그 endpoint를 빼고 옮기면 첫 행에 든다.
- `account`가 주입받는 procurement adapter 둘(`OPEN_AUCTION_FILTER_COUNTS_READER`, `SHARED_CUSTOMER_READER`)과 procurement 대부분이 주입받는 account의
  `REGISTERED_BUSINESS_READER`는 `DatabaseModule`에 남긴다. 두 모듈이 서로 import하지 않게 하는 자리는 `account`를 옮기는 issue에서 정한다.

`account`, `entitlement`, `operations`는 같은 규칙을 따르되 procurement가 끝난 뒤 따로 issue를 만든다.

### 경로를 글자로 적어 둔 곳

옮길 때 import 말고도 고쳐야 하는 검사와 문서다. 해당 파일을 옮기는 PR이 함께 고친다.

| 옮기는 것 | 함께 고칠 곳 |
| --- | --- |
| 첫 기능의 adapter | `tools/architecture/check-server-boundaries.mjs`와 `packages/db/src/ddl-authority.test.ts`(`modules/<모듈>/` 바로 아래 계층만 본다) |
| 조회 계획을 재는 reader | `apps/server/fixtures/read-plan/plan-scenarios.ts` |
| `drizzle-auction-reader.ts` | AGENTS 17, `check-semantic-values.mjs`, `check-stack-docs.mjs`, `c4.md`, `arc42.md`, `time-and-value-contracts.md` |
| `value-model-selection.ts` | `packages/state-words/src/value-models.test.ts`, `docs/architecture/value-model-registry.md` |
| `domain/__fixtures__/segment-position-pick-lab.json` | `apps/dataplane/tests/value_check/test_segment.py` |
| `auction.presenter.ts` | `apps/server/tools/built-package-consumer.test.ts` |
| 표본을 위치로 읽는 시험 | `market-position-pick-parity.test.ts`, `learned-pick-queries.test.ts` |

## Consequences

- adapter를 가진 기능을 지울 때 고칠 바깥 운영 파일이 3개에서 1개(`procurement.module.ts`의 imports)로 준다. PR 작성자가 기능마다 센 값을 남긴다.
- `database.module.ts`, `database.tokens.ts`, `procurement.module.ts`를 여러 세션이 함께 고치며 생기던 충돌이 준다. 기능을 더하는 PR은 imports 한 항목만 더한다.
- `DATABASE` 토큰이 생기므로 module이 아닌 파일이 query builder를 주입받을 길이 열린다. 결정 2의 검사가 이것을 막으므로 토큰과 검사는 같은 PR에서 들어간다.
- 경로가 한 단계 깊어진다. `check-server-boundaries.mjs`를 함께 넓히지 않으면 옮긴 파일이 조용히 검사에서 빠진다. 그래서 시범 이동 PR에서 먼저 넓힌다.
- 옮기는 동안 옛 자리와 새 자리가 함께 있다. 옛 파일 목록이 남은 양을 보여 준다.

## Rejected alternatives

- **지금 구조 유지.** 옮기는 비용은 없다. 그러나 지금도 기능을 고치는 커밋 10개 중 4개가 폴더 세 곳 이상을 오가고, 기능이 늘수록 배선 파일을 함께 고치는 PR도 늘어난다.
- **파일만 기능 폴더로 옮기고 배선은 `DatabaseModule`에 둔다.** 옮기기는 쉽지만 지울 때 고칠 바깥 파일이 3개 그대로다.
- **기능이 provider 배열을 내보내고 `DatabaseModule`이 모은다.** 토큰 파일은 사라지지만 platform이 기능을 아는 의존이 남는다.
- **기능마다 최상위 모듈(`modules/<기능>`)로 올린다.** 모듈 사이 import 규칙을 그대로 쓸 수 있다. 대신 조달, 계정, 이용권, 운영이라는 업무 경계가
  폴더에서 사라지고 모듈이 다섯에서 서른 넘게로 늘어난다.
- **기능 폴더 안에서 계층을 없앤다.** 파일이 적은 기능은 더 읽기 쉽다. 그러나 계층 방향 검사와 wire 타입 검사가 폴더 이름으로 판정하므로 두 검사가 근거를 잃는다.
