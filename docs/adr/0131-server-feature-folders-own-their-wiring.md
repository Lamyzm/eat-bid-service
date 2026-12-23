# 0131 — 서버 기능을 폴더 하나에 모으고, 그 기능의 Nest 배선도 그 폴더가 소유한다

- Status: Proposed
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

반대 증거가 이미 저장소에 있다. `value-check.module.ts`는 자기 adapter를 모듈 안에서 직접 만들고, 그 기능을 지울 때 고칠 바깥 운영 파일은
`procurement.module.ts` 하나다.

**ADR 0045가 슬라이스를 기각한 까닭은 지금 안에는 해당하지 않는다.** 0045는 "port/adapter 분리가 값을 하고 테스트 263개가 그 이음매를 쓴다"를
이유로 들었다. 기능 폴더와 port/adapter 분리를 둘 중 하나로 본 것이다. 기능 폴더 **안에** 계층을 두면 둘 다 가진다. 이음매를 쓰는 시험은 지금
procurement 단위 시험 80개 파일 534건으로 늘었고, 모두 port를 대역으로 바꿔 use case를 직접 만들거나 adapter를 직접 부른다. 폴더를 옮기면
이 시험들은 import 경로만 바뀐다.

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

2. **기능 모듈이 자기 controller, use case와 adapter를 등록한다.** `DatabaseModule`은 연결 수명주기, readiness, transaction 둘(`UNIT_OF_WORK`,
   `READ_SNAPSHOT`)만 소유하고, 연결을 닫을 수 없는 query builder 토큰 `DATABASE`를 내보낸다. **`DATABASE`는 `*.module.ts`만 import할 수 있고 검사가
   막는다.** controller와 use case가 query builder에 닿지 못한다는 ADR 0016의 규칙은 이 검사로 지킨다. 옮긴 뒤 `platform/`은 `modules/`를 import하지 않는다.
   Nest 공식 문서가 권하는 모양과 같다. 연결은 전역 모듈이 갖고, 저장소는 쓰는 기능 모듈이 등록한다(`TypeOrmModule.forFeature`).

3. **DI 토큰은 필요할 때만 둔다.** 기능 안에서만 쓰는 adapter는 module factory에서 바로 만든다. e2e가 앱을 띄우며 대역으로 바꾸는 port는 토큰을 남기고
   그 토큰은 port 파일 옆에 둔다. procurement에서는 지금 11개다.

4. **함께 쓰는 코드는 `shared/<개념>/`에 두고, 쓰는 기능이 둘 이상일 때만 만든다.** provider가 필요하면 개념마다 모듈을 두어 export한다. 모든 공용
   코드를 모은 `SharedModule`은 만들지 않는다. 업무 뜻이 없는 도우미(행 값 변환, mart build 계보, KST 날짜)를 모듈 둘 이상이 쓰면 `platform/`이나
   `packages/domain`이 갖는다. 모양만 비슷한 코드 두 벌은 함께 고치지 않으면 틀리는 사이가 아닌 한 합치지 않는다(FF-K2).

5. **import 방향은 기능 → `shared` → `platform`이다.** 기능끼리 import하지 않고, `shared`는 기능을 import하지 않는다. 다른 모듈의 내부를 import하지 않는
   규칙은 그대로다. 옮기는 동안 기능 폴더는 아직 옮기지 않은 파일을 쓸 수 있지만, 옮기지 않은 파일이 기능 폴더를 import할 수는 없다. 조립 파일
   (`procurement.module.ts`)과 시험만 예외다.

6. **시험은 기능을 따라간다.** 단위 시험은 옮긴 파일 옆에 그대로 둔다. 한 기능만 보는 통합 시험은 기능 폴더의 `testing/`으로 옮기고, 여러 기능을
   함께 띄우는 시험은 `src/testing`에 남긴다. 옮길 때 단언, fixture와 SQL은 바꾸지 않는다.

7. **쓰는 화면이 없는 endpoint는 옮기지 않는다.** 되살릴지 지울지를 사장님이 먼저 정한다. ADR 0075가 걷을 화면을 옮기지 않은 것과 같다.

8. **한 번에 기능 하나씩, 동작을 바꾸지 않고 옮긴다.** PR 본문에 "그 폴더를 지우면 고칠 바깥 파일 수"를 옮기기 전과 뒤로 나란히 적는다. 공개 계약,
   OpenAPI 산출물과 화면은 별도 배포 단위의 약속이라 따로 센다.

9. **검사는 홈 서버 작업이 끝난 뒤 켠다.** #1241, #1242, #1243이 병합된 뒤 다음을 켠다. 새 운영 파일은 기능 폴더나 `shared/`에만 만든다. 결정 2·5의
   import를 막는다. 옛 파일과 지금 위반 47건은 줄어들기만 하는 목록에 적는다. `check-architecture.ts`를 CI가 부르는 `run-checks.mjs`에 잇는다.
   서버와 dataplane 코드를 바꾼 PR은 본문에 서버 구조 리뷰를 적는다(`REVIEW.md`).

10. **dataplane 파일은 옮기지 않는다.** 이미 단계(`ingest`, `source`, `pipeline`, `core`, `mart`)와 기능(`learned_pick`, `value_check`, `monitoring`)으로
    나뉘어 있다. 같은 질문으로 재면 최근 30일 커밋 39개 중 22개가 폴더 하나만 고쳤고, `value_check`를 지울 때 고칠 바깥 파일은 `composition.py`와
    `cli/main.py` 둘이다. 어긋난 곳은 거꾸로 된 import 네 갈래(`ingest`→`pipeline` 2, `failures`→`pipeline` 1, `source`→`ingest` 2,
    `learned_pick`→`pipeline` 1개 파일)와 1,468줄짜리 `composition.py`다. 그 파일을 고치는 issue에서 함께 다룬다.

### procurement 기능 폴더 목록

"전용"은 그 기능의 endpoint에서만 닿는 운영 파일, "바깥"은 지금 그 기능을 지울 때 고칠 바깥 운영 파일 수다.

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
| `result` | getMyAuctionLedger, listMyAuctionLedgerArrivals, getMyResultPeriods, listMyAreaAwards | 10 | 3 |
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

Web과 확장 어디에도 부르는 코드가 없어 결정 7에 해당하는 묶음은 다섯이다(계약 객체 이름으로 찾은 결과, 시험과 fixture 제외).

| 묶음 | endpoint | 전용 | 화면이 사라진 때 |
| --- | --- | --- | --- |
| `floor-line` | 4 | 13 | 2026-12-16 #928이 `/floor`를 걷었다 |
| `bid-review` | 1 | 8 | 2026-12-08 #311이 성적 화면을 공고 장부 위에 새로 지었다 |
| `area-analysis` | 1 | 4 | 2026-12-16 #928 |
| `operator-number-link` | 5 | 5 | 처음부터 화면이 없다(#399). 운영자가 직접 부르는 명령인지 확인이 필요하다 |
| getMyOrganizationRecord | 1 | `organization-detail`에 포함 | 화면이 붙은 적이 없다 |

두 기능 이상이 쓰는 파일은 154개이고 개념으로 묶으면 `shared/value`(값 고르기와 표시 장부, 62), `shared/area`(24), `shared/auction-ledger`(18),
`shared/firm`(15), `shared/auction`(11), `shared/open-auction`(9), `shared/organization`(3)이다. 남은 12개는 `platform/`이나 `packages/domain`으로 갈
도우미다. 값 계산 안의 순환 때문에 실제보다 넓게 잡힌 수라서, 옮길 때 import를 보고 한 기능의 것으로 내려보낸다.

### `procurement.module.ts`를 나누는 차례

use case가 다른 use case를 주입받으면 그 use case가 먼저 자기 모듈에서 export돼야 한다. 그래서 차례는 이렇다.

1. 다른 use case를 주입받지 않는 기능: `auction-item-cells`, `my-bid-observations`, `award-points`, `analysis`, `eligibility-area`, `area-market`,
   `business-eat-observation`, `value-check`, `auction-roster`, `open-auctions`, `operator-business-area`
2. `shared/auction-ledger`와 `shared/value`. `DecideMarketPick`, `DecideMorningHabitPick`, `DecideLearnedPick`, `DecideFirmValueModels`, `QuietBidDisplayLedger`를
   export한다. 순환 10건을 이때 푼다.
3. 이 둘을 주입받는 기능: `bid-board`, `auction-bid-position`, `business-bid-value`, `auction-detail`, `auction-past-values`, `operator-firm`, `firm-detail`,
   `head-search`, `organization-detail`, `auction-ledger`
4. `home`과 `result`. 홈 서버 작업이 끝난 뒤에 옮긴다.

`account`, `entitlement`, `operations`는 같은 규칙을 따르되 procurement가 끝난 뒤 따로 issue를 만든다.

## Consequences

- adapter를 가진 기능을 지울 때 고칠 바깥 운영 파일이 3개에서 1개(`procurement.module.ts`의 imports)로 준다. PR 작성자가 기능마다 센 값을 남긴다.
- `database.module.ts`, `database.tokens.ts`, `procurement.module.ts`를 여러 세션이 함께 고치며 생기던 충돌이 준다. 기능을 더하는 PR은 imports 한 항목만 더한다.
- `DATABASE` 토큰이 생기므로 module이 아닌 파일이 query builder를 주입받을 길이 열린다. 결정 2의 검사가 이것을 막으므로 토큰과 검사는 같은 PR에서 들어간다.
- 경로가 한 단계 깊어진다. `tools/architecture/check-server-boundaries.mjs`는 `<모듈>/application/`만 보므로 기능 폴더를 함께 보도록 같은 PR에서 넓힌다.
  넓히지 않으면 옮긴 파일이 조용히 검사에서 빠진다.
- `drizzle-auction-reader.ts`의 경로는 AGENTS 17과 의미 값 검사가 고정하고 있다. 이 파일은 `shared/auction`을 옮길 때 그 검사, AGENTS, c4, arc42와 함께 바꾼다.
- 옮기는 동안 옛 자리와 새 자리가 함께 있다. 옛 파일 목록이 남은 양을 보여 준다.

## Rejected alternatives

- **지금 구조 유지.** 옮기는 비용은 없다. 그러나 기능을 고치는 커밋 10개 중 4개가 폴더 세 곳 이상을 오가는 비용과 배선 파일의 충돌이 기능 수만큼 는다.
- **파일만 기능 폴더로 옮기고 배선은 `DatabaseModule`에 둔다.** 옮기기는 쉽지만 지울 때 고칠 바깥 파일이 3개 그대로다.
- **기능이 provider 배열을 내보내고 `DatabaseModule`이 모은다.** 토큰 파일은 사라지지만 platform이 기능을 아는 의존이 남는다.
- **기능마다 최상위 모듈(`modules/<기능>`)로 올린다.** 모듈 사이 import 규칙을 그대로 쓸 수 있다. 대신 조달, 계정, 이용권, 운영이라는 업무 경계가
  폴더에서 사라지고 모듈이 다섯에서 서른 넘게로 늘어난다.
- **기능 폴더 안에서 계층을 없앤다.** 파일이 적은 기능은 더 읽기 쉽다. 그러나 계층 방향 검사와 wire 타입 검사가 폴더 이름으로 판정하므로 두 검사가 근거를 잃는다.
