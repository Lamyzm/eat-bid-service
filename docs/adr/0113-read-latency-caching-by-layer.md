# 0113 — 조회 지연은 계층마다 따로 고치고, 서버 재사용은 공개 사실 port에만 둔다

- Status: Proposed
- Date: 2026-12-10
- Supersedes: 없음
- 관계: [0028](0028-cache-components-and-self-hosted-cache.md)(web `use cache` 범위)과
  [0036](0036-read-cache-tags-and-invalidation-owner.md)(web 태그 무효화)을 바꾸지 않는다. 서버 쪽 재사용은
  [0045](0045-server-module-presentation-seam.md) 결정 4(캐시는 port를 감싸는 infrastructure 장식자)를 따른다.
  DB 메모리·백업 항목은 열린 PR #356(느린 질의 관측, ADR 0082 초안)과 [0084](0084-small-transactions-and-database-owned-locks.md)·
  [0085](0085-postgres-on-cloudnativepg.md)의 남은 운영 반영에 기댄다.
- Issue: #578

## Context

사장님 지시(2026-12-10)는 "조회가 느릴 것이다, Cloudflare 같은 곳의 캐시를 쓸 수 있으면 쓰자, 구조적으로 고치자"였다.
실측(운영 eatbid-prod, 전부 읽기 전용, 근거 전문은 #578 댓글)은 다음과 같다.

**앞단.** 공개 도메인은 Cloudflare 무료 요금제 프록시이며, 클러스터 안 cloudflared가 Traefik으로 붙는다. 한국에서 엣지
colo가 ICN이 아니라 HKG·KIX·NRT로 잡혀, 엣지가 바로 돌려주는 정적 파일도 TTFB가 0.35~0.44초다. 이것이 바닥이다.
`_next/static`은 `immutable`이고 엣지에서 HIT한다. 계정 화면 HTML은 Next가 `private, no-store`로 내고, `/api/v1/**`는
401을 포함해 `private, no-store`와 `Vary: Cookie`로 나간다. Cloudflare 문서 기준으로 ICN 경로는 Enterprise 밖에서 바꿀
공식 수단이 없고, Argo Smart Routing은 엣지에서 origin으로 가는 구간만 줄인다.

**서버.** 2주 동안 1초를 넘은 곳은 전부 계정마다 다른 `/me` 조회다. p50/p95는 다음과 같다.

| 조회 | p50 | p95 |
|---|---|---|
| 복기 | 3.7초 | 7.8초 |
| 하한 투찰 | 5.0초 | 7.3초 |
| 오늘 판 | 1.3초 | 3.4초 |
| 장부 | 0.4초 | 1~2.5초 |

장부의 p95 15초는 #337 이전 사고분이다. 나머지 조회는 100ms 아래다.

**DB.** 로컬 서버가 실제로 던진 SQL을 DB 파드 안에서 두 번 `EXPLAIN ANALYZE`로 재실행했다. 같은 질의가 cold일 때
warm보다 7~28배 느렸다. 복기 달 목록은 3,505ms 대 123ms, 장부(업체 셋)는 1,226ms 대 555ms였다. DB 적중률은 92.6%,
`shared_buffers`는 2GB이고, 올해 투찰 표만 9.5GB다. 이 표의 heap 적중률은 0.48이다. 매시 pg_dump, 백필·재처리가
메모리를 계속 바꿔 끼운다. 순차 스캔을 누가 하는지는 `pg_stat_statements`가 운영에 아직 없어 가를 수 없다(PR #356 미병합).

**정리.** p95를 만드는 것은 엣지가 아니라 계정별 조회의 cold 읽기와 그 위의 반복 계산이다. 엣지에서 캐시할 수 있는
응답(공개 정적 자원)은 이미 캐시되고 있다.

## Decision

1. **계층마다 따로 판단한다.** 엣지·HTTP 헤더·서버 재사용·DB를 하나의 "캐시"로 묶지 않는다. 계층마다 누가 무엇을
   소유하는지와 다른 계정으로 새는 길을 따로 닫는다.
2. **엣지(Cloudflare)는 정적 자원만 캐시한다.** HTML과 `/api` 응답을 엣지에 두지 않는다. 계정 화면 값어치가 없는 데
   비해 누출 사고 위험만 있다. Cache Everything·Edge TTL 덮어쓰기를 켜지 않는다. 방어선으로 세션 쿠키가 있는 요청은
   Bypass하는 Cache Rule을 둘 것을 권한다(사람 결정, #578). origin 헤더(`private, no-store`, `Vary: Cookie`)는 이미 있다.
   이 결정은 그 헤더를 지우거나 약하게 하는 변경을 막는다.
3. **서버 재사용은 "공개 사실 port"에만 둔다.** 같은 pod의 모든 요청이 나눠 받으므로 다음 넷을 모두 만족하는 port만
   감싼다.
   - 키가 답을 완전히 정한다.
   - 답이 요청한 워크스페이스·principal·이용권과 무관한 eaT 공개 사실이다.
   - 그 port를 부르기 전에 use case가 권한을 판정한다.
   - 데이터 버전(활성 mart build 등)을 키에 넣거나 수명으로 신선도 상한을 둔다.

   use case 결과(응답 전체), 사용자 상태(app 스키마), 장부·배정처럼 읽으면서 쓰는 경로는 넣지 않는다. 오늘 판은
   요청마다 화면 장부(0068)와 배정(0071)을 쓰므로 응답 단위 캐시를 금지한다. 저장소는 pod 안의 수명·개수 상한 LRU
   하나(`BoundedLifetimeCache`)이며, 서버 replica는 1이다. replica를 늘리면 pod마다 갈라지고, 그래도 각 항목의 정확성은
   위 넷이 지킨다. 공유 저장소(Redis 등)는 측정된 필요 없이는 두지 않는다(AGENTS 11).
4. **창이 "지금"에서 끝나는 읽기는 닫힌 달과 이번 달로 나눈다.** 닫힌 달 몫만 키로 재사용하고, 이번 달 몫은 매번
   읽어 붙인다. 이 방식은 다음 조건을 모두 갖춘 port에만 쓴다.
   - 결과가 행마다 개찰 시각 하나로 어느 몫에 드는지 정해진다.
   - 행 사이에 집계가 없다.
   - 정렬이 개찰 시각 오름차순이다.

   적용 전에 운영 자료로 "창 전체 = 닫힌 달 ∪ 이번 달"의 행 diff가 0임을 PR에 남긴다. 첫 적용은 업체 장부
   `findBySupplier`다. 키는 (업체, 창 시작, 닫힌 경계, 활성 `org_round_summary` build)이고 수명은 15분이다. 업체 셋
   모두 diff 0줄이었고, 적중 뒤 DB 시간은 2,068ms(cold)·573~688ms(warm)에서 1.9ms로 줄었다.
5. **core를 직접 읽는 "최신 revision" port는 같은 분할을 바로 쓰지 않는다.** 아침 갱신(`findMarketRounds`·
   `findFirmBids`)과 맞춤 시장 회차는 창 경계에 걸친 revision 선택과 업체 순 정렬 때문에 4의 조건을 바로 만족하지
   않는다. 각각 따로 행 diff를 증명하는 변경에서만 적용한다.
6. **DB 계층은 운영 설정이라 사람이 정한다.** 코드 PR은 이 계층을 바꾸지 않는다. 권하는 순서는 다음과 같다.
   - (a) `pg_stat_statements` 켜기(PR #356 병합과 그 bootstrap)로 순차 스캔의 주인부터 가린다.
   - (b) `shared_buffers`를 2GB에서 6GB로 올린다(재시작, 노드 메모리 66% 사용 중 확인 뒤).
   - (c) 매시 pg_dump를 연속 백업으로 바꾼다(0085).
   - (d) 색인은 (a)가 가린 질의에 한해 Drizzle 마이그레이션으로 낸다. 병합 전 migrator 역할로 `BEGIN…ROLLBACK`
     시험 결과를 PR에 남긴다.
7. **전후는 같은 방법으로 잰다.** 서버는 OpenObserve의 `request_completed`(경로별 p50/p95, 같은 기간 길이)로 잰다.
   DB는 붙잡은 SQL의 파드 안 `EXPLAIN ANALYZE` 두 번으로 잰다. 엣지는 `curl`의 TTFB와 `cf-cache-status`로 잰다. 숫자는
   #578에 남긴다.

## Consequences

- 장부는 사장님이 화면을 오가며 15분 안에 다시 열 때 지난 달들을 다시 읽지 않는다. 운영 12-09 10:09~10:17에 6번 다시
  연 기록이 있다. 첫 열기와 mart build가 바뀐 뒤의 첫 열기는 지금과 같다.
- 지난 달의 늦은 정정(같은 revision에 붙는 낙찰 결정·단독입찰 코드)은 최대 15분 늦게 보인다. 회차 요약이 다시 만들어지면
  키가 바뀌어 바로 보인다.
- 재사용 값은 use case의 읽기 스냅샷(repeatable read) 밖에서 만들어졌을 수 있다. 권한 판정·사용자 상태는 매 요청
  스냅샷에서 새로 읽으므로 권한과 자료가 어긋날 수 있는 것은 공개 사실의 신선도뿐이다. 그 상한은 수명이다.
- 엣지 colo 경로(HKG·KIX·NRT)가 주는 0.35~0.44초는 코드로 줄일 수 없다. 요금제를 올려도 공식 수단이 없다.
- 첫 열기(cold)는 서버 재사용으로 줄지 않는다. 그 몫은 결정 6(DB 메모리·백업)이 맡는다.

## Rejected alternatives

- **Cloudflare Cache Everything·Edge TTL로 HTML·API를 엣지에 둔다** — 계정별 응답이 전부라 적중할 것이 없다. 쿠키가
  캐시 키에 들지 않아 한 번의 설정 실수가 다른 계정 화면 노출이 된다.
- **Argo Smart Routing·요금제 상향** — 느린 구간(사용자→엣지, cold SQL)을 줄이지 않는다.
- **Next `use cache: private`** — 요청 사이 서버 저장을 하지 않아 SQL 1~3초를 줄이지 않는다.
  `use cache`에 사용자 식별자를 넣는 것은 0028 결정 4가 금지한다.
- **use case 응답을 워크스페이스 키로 통째 캐시한다** — 장부·배정 쓰기가 빠지고, 이용권 만료·사업장 변경 같은 시간
  경과 상태를 무효화할 사건이 없다.
- **창 끝을 분 단위로 반올림해 키를 맞춘다** — 답의 뜻(지금까지의 개찰)을 바꾼다.
- **공유 캐시(Redis)를 먼저 둔다** — replica 1에서 측정된 필요가 없고 운영 의존이 늘어난다.
- **색인부터 더한다** — 순차 스캔의 주인을 모르고 더하면 쓰기 비용만 늘 수 있다. `pg_stat_statements`가 먼저다.
