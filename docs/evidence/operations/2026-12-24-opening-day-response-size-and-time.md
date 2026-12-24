# 개찰 하루 응답의 크기와 시간 원시 기록 — 2026-12-24 (#1293)

**가장 많은 날의 전국 응답은 원본 2,982KB, gzip 332KB, p95 902ms다.** [ADR 0134](../../adr/0134-reserve-price-draw-and-opening-day.md) `크기와 시간`의 숫자가 나온 출력을
그대로 옮겼다. 모두 개발 PC에서 잰 값이고 운영 값은 아직 없다. 배포 뒤에 확인할 것은 5절에 있다.

## 1. 측정 조건

| 항목 | 값 |
| --- | --- |
| DB | `postgres:16-alpine` 일회용 container, 기본 설정, 저장소 migration 전부 적용 |
| 자료 | 명단 1,556,987줄, 개정본 47,292개. 2026-09-16 백업에서 읽은 하루치 공고와 명단을 날마다 정해 둔 공고 수(74, 700, 2,481, 4,037)만큼 되풀이하고, 합성 공고 4만 건을 2025-01~2026-03에 흩었다 |
| 부르는 법 | `createApp`으로 띄운 서버에 HTTP로 요청하고 본문을 끝까지 받은 시간. 처음 2번은 버리고 하루·목록·명단 묶음은 12번, 304와 내 값은 8번을 셌다. 횟수가 적어 p95는 가장 느린 한 번과 같다. 서버 시계는 2026-03-12 12:00(KST)로 고정했다 |
| 크기 | 압축하지 않은 본문을 받아 `node:zlib`의 gzip과 brotli 4단계로 직접 압축했다. 서버가 압축해 보낸 크기가 아니다 |
| 코드 | 2절과 3절의 `고치기 전`은 `6db7baad0`, 3절의 세 번은 `415e95f25`. 그 뒤 하루 응답의 SQL과 본문은 바꾸지 않았다 |

측정 스크립트는 저장소에 넣지 않는다. 실제 업체명과 기관명이 든 로컬 자료 파일을 읽어 DB를 채우는데, 저장소는 공개다. 다시 잴 때는
`apps/server/fixtures/disposable-database.fixture.ts`로 DB를 띄우고 위 조건으로 자료를 채운다.

칸 이름: `count`는 응답의 공고 수(목록은 날짜 수), `bids`는 넣은 값 수와 겹친 점을 줄인 뒤의 점 수, `kb`·`gzipKb`·`brotli4Kb`는 본문 크기, `p50`·`p95`·`max`는 ms다.

## 2. 하루 응답, 304, 목록, 명단 묶음

이름의 괄호는 채운 공고 수다. 같은 날에 떨어진 합성 공고가 더해져 `count`가 조금 크다.

```json
{"name":"2026-03-10 전국(74)","status":200,"count":74,"bids":[2869,2435],"kb":57.7,"gzipKb":8.3,"brotli4Kb":7.8,"p50":34,"p95":48,"max":48}
{"name":"2026-03-10 시도 하나","status":200,"count":24,"bids":[373,347],"kb":18.4,"gzipKb":3,"brotli4Kb":2.8,"p50":20,"p95":27,"max":27}
{"name":"2026-03-10 304","status":304,"count":0,"bids":[0,0],"kb":0,"gzipKb":0,"brotli4Kb":0,"p50":36,"p95":45,"max":45}
{"name":"2026-03-11 전국(700)","status":200,"count":700,"bids":[27200,22740],"kb":512.9,"gzipKb":63.3,"brotli4Kb":61.2,"p50":171,"p95":217,"max":217}
{"name":"2026-03-11 시도 하나","status":200,"count":206,"bids":[3706,3250],"kb":141.7,"gzipKb":17.2,"brotli4Kb":16.3,"p50":59,"p95":64,"max":64}
{"name":"2026-03-11 304","status":304,"count":0,"bids":[0,0],"kb":0,"gzipKb":0,"brotli4Kb":0,"p50":135,"p95":157,"max":157}
{"name":"2026-02-24 전국(2481)","status":200,"count":2566,"bids":[97413,80850],"kb":1852.5,"gzipKb":217.6,"brotli4Kb":200.4,"p50":496,"p95":775,"max":775}
{"name":"2026-02-24 시도 하나","status":200,"count":638,"bids":[37158,30674],"kb":495.9,"gzipKb":60.7,"brotli4Kb":59.4,"p50":147,"p95":211,"max":211}
{"name":"2026-02-24 304","status":304,"count":0,"bids":[0,0],"kb":0,"gzipKb":0,"brotli4Kb":0,"p50":460,"p95":547,"max":547}
{"name":"2026-03-03 전국(4037)","status":200,"count":4131,"bids":[160692,133379],"kb":2982.1,"gzipKb":331.6,"brotli4Kb":223.7,"p50":726,"p95":902,"max":902}
{"name":"2026-03-03 시도 하나","status":200,"count":1001,"bids":[62525,51459],"kb":785,"gzipKb":78.5,"brotli4Kb":65.2,"p50":208,"p95":239,"max":239}
{"name":"2026-03-03 304","status":304,"count":0,"bids":[0,0],"kb":0,"gzipKb":0,"brotli4Kb":0,"p50":701,"p95":752,"max":752}
{"name":"개찰일 목록(전체)","status":200,"count":363,"bids":[0,0],"kb":229.3,"gzipKb":15.3,"brotli4Kb":18.7,"p50":105,"p95":113,"max":113}
{"name":"개찰일 목록(내 10곳)","status":200,"count":362,"bids":[0,0],"kb":68.1,"gzipKb":4.4,"brotli4Kb":4.7,"p50":45,"p95":49,"max":49}
{"name":"명단 48건 묶음","status":200,"count":0,"bids":[0,0],"kb":367,"gzipKb":42.4,"brotli4Kb":38.4,"p50":79,"p95":96,"max":96}
```

본문을 나눴을 때의 gzip(KB):

| 날 | 공고 줄 | 점 | 제목·기관·품목·낙찰 이름 | 이름을 뺀 본문 |
| --- | --- | --- | --- | --- |
| 74건 | 5.7 | 2.3 | 2.5 | 5.7 |
| 700건 | 42.0 | 20.3 | 19.0 | 42.3 |
| 2,481건 | 146.3 | 70.4 | 66.1 | 145.1 |
| 4,037건 | 230.3 | 100.5 | 101.7 | 215.7 |

## 3. 내 값 응답

`가운데`, `상위 10%`, `가장 많은 10곳`은 2026-03-03에 넣은 공고 수로 줄 세운 업체에서 10곳씩 고른 것이다. 시간 칸은 `p50 / p95`(ms)다.

| 날과 업체 | 줄 | 원본 KB | gzip KB | 고치기 전 | 1회 | 2회 | 3회 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-03-10 내 값(가운데) | 2 | 1 | 0.4 | 30 / 39 | 30 / 31 | 30 / 44 | 30 / 35 |
| 2026-03-11 내 값(가운데) | 11 | 5 | 0.8 | 36 / 48 | 36 / 43 | 35 / 41 | 37 / 45 |
| 2026-02-24 내 값(가운데) | 23 | 9.5 | 1.1 | 37 / 48 | 38 / 46 | 36 / 45 | 41 / 51 |
| 2026-03-03 내 값(가운데) | 40 | 18.3 | 1.5 | 43 / 48 | 46 / 57 | 42 / 49 | 53 / 57 |
| 2026-03-10 내 값(상위 10%) | 21 | 11 | 1.1 | 37 / 43 | 38 / 43 | 38 / 40 | 38 / 47 |
| 2026-03-11 내 값(상위 10%) | 215 | 105.4 | 6.9 | 120 / 252 | 74 / 90 | 72 / 83 | 75 / 94 |
| 2026-02-24 내 값(상위 10%) | 787 | 321.8 | 21.3 | 331 / 608 | 160 / 190 | 168 / 196 | 162 / 201 |
| 2026-03-03 내 값(상위 10%) | 1,353 | 657.4 | 38.3 | 569 / 817 | 278 / 320 | 267 / 318 | 437 / 651 |
| 2026-03-10 내 값(가장 많은 10곳) | 72 | 36.4 | 2.8 | 58 / 77 | 46 / 53 | 45 / 52 | 55 / 77 |
| 2026-03-11 내 값(가장 많은 10곳) | 744 | 362.5 | 23.1 | 255 / 340 | 163 / 206 | 146 / 180 | 193 / 242 |
| 2026-02-24 내 값(가장 많은 10곳) | 2,677 | 1,091.9 | 71 | 1,483 / 1,735 | 617 / 872 | 493 / 556 | 693 / 917 |
| 2026-03-03 내 값(가장 많은 10곳) | 4,452 | 2,134.5 | 131.5 | 3,608 / 4,245 | 1,128 / 1,724 | 1,994 / 2,724 | 1,087 / 1,508 |

장부 SQL의 옛 문장과 새 문장(`415e95f25`). 여덟 조건 모두 결과가 같았다. 날짜는 끝 날을 넣지 않는다.

| 업체 | 기간 | 줄 | 옛 문장 ms | 새 문장 ms |
| --- | --- | --- | --- | --- |
| 많은 10곳 | 2026-02-24 ~ 2026-02-25 | 2,677 | 1,304 | 216 |
| 많은 10곳 | 2026-03-03 ~ 2026-03-04 | 4,452 | 3,194 | 482 |
| 많은 10곳 | 2026-03-01 ~ 2026-03-13 | 5,293 | 4,824 | 614 |
| 많은 10곳 | 2015-01-01 ~ 2026-03-13 | 10,123 | 22,665 | 2,935 |
| 나머지 업체 | 2026-02-24 ~ 2026-02-25 | 810 | 175 | 80 |
| 나머지 업체 | 2026-03-03 ~ 2026-03-04 | 1,393 | 424 | 139 |
| 나머지 업체 | 2026-03-01 ~ 2026-03-13 | 1,674 | 611 | 131 |
| 나머지 업체 | 2015-01-01 ~ 2026-03-13 | 5,591 | 10,259 | 1,858 |

## 4. 개찰일 목록의 SQL

운영 전체 규모의 합성 자료(개정본 3,432,066개, 회차 요약 4,080,000줄 = 공고 204만 건의 build 둘)에서 `EXPLAIN (ANALYZE, BUFFERS)`를 네 번씩 돌렸다.
`shared_buffers` 128MB, `work_mem` 16MB다.

| 문장 | 실행 시간 ms |
| --- | --- |
| 저장소 문장(`openingDayListQuery`): 한 번 읽고 낙찰 없는 공고만 상태 확인 | 507 / 466 / 460 / 521 |
| 개정본을 공고마다 조인 | 2,128 / 1,379 / 1,307 / 1,256 |

저장소 문장의 네 번째 계획:

```
Limit  (cost=1478555.16..1478955.71 rows=16022 width=48) (actual rows=5345 loops=1)
  Buffers: shared hit=70832
  CTE year_round
    ->  Bitmap Heap Scan on org_round_summary summary_1  (cost=2971.34..112211.04 rows=160228 width=32) (actual rows=160000 loops=1)
          Recheck Cond: ((build_id = 2) AND (opened_at >= '2025-12-23 15:00:00+00'::timestamp with time zone) AND (opened_at < '2026-12-24 15:00:00+00'::timestamp with time zone))
          Filter: (quarantine_reason IS NULL)
          Heap Blocks: exact=4001
          Buffers: shared hit=4180
          ->  Bitmap Index Scan on org_round_summary_build_opened_idx  (cost=0.00..2931.28 rows=160228 width=0) (actual rows=160000 loops=1)
                Index Cond: ((build_id = 2) AND (opened_at >= '2025-12-23 15:00:00+00'::timestamp with time zone) AND (opened_at < '2026-12-24 15:00:00+00'::timestamp with time zone))
                Buffers: shared hit=179
  ->  HashAggregate  (cost=1366344.12..1366744.67 rows=16022 width=48) (actual rows=5345 loops=1)
        Group Key: (((year_round.opened_at AT TIME ZONE 'Asia/Seoul'::text))::date)::text, year_round.region_sido_code_value_id
        Batches: 1  Memory Usage: 1809kB
        Buffers: shared hit=70832
        ->  Result  (cost=0.00..1364341.32 rows=160224 width=49) (actual rows=152509 loops=1)
              Buffers: shared hit=70832
              ->  Append  (cost=0.00..1361136.84 rows=160224 width=17) (actual rows=152509 loops=1)
                    Buffers: shared hit=70832
                    ->  CTE Scan on year_round  (cost=0.00..3204.56 rows=159427 width=17) (actual rows=143337 loops=1)
                          Filter: (winner_supplier_party_id IS NOT NULL)
                          Rows Removed by Filter: 16663
                          Buffers: shared hit=4180
                    ->  CTE Scan on year_round year_round_1  (cost=0.00..1357131.16 rows=797 width=17) (actual rows=9172 loops=1)
                          Filter: ((winner_supplier_party_id IS NULL) AND (((SubPlan 2))::text <> '공고취소'::text))
                          Rows Removed by Filter: 150828
                          Buffers: shared hit=66652
                          SubPlan 2
                            ->  Index Scan using auction_revision_attempt_pair_key on auction_revision revision  (cost=0.43..8.45 rows=1 width=12) (actual rows=1 loops=16663)
                                  Index Cond: (auction_revision_id = year_round_1.auction_revision_id)
                                  Buffers: shared hit=66652
Planning Time: 0.207 ms
JIT:
  Functions: 27
  Options: Inlining true, Optimization true, Expressions true, Deforming true
Execution Time: 521.256 ms
```

## 5. 배포 뒤 확인할 것

- [ ] **운영 엣지가 하루 응답을 압축하는지.** 서버와 Traefik에는 압축 설정이 없어 Cloudflare가 압축하지 않으면 원본 약 3MB가 그대로 나간다. 로그인한 브라우저에서
  `GET /api/v1/opening-days/2026-03-03`의 응답 헤더 `content-encoding`과 내려받은 크기를 본다. 압축되지 않으면 서버나 Traefik에 압축을 켜는 일을 따로 연다.
- [ ] **엣지를 지나도 304가 나오는지.** 같은 날을 다시 열어 요청에 `If-None-Match`가 실리고 응답이 304인지 본다.
- [ ] **운영 시간이 등급(`analysis`, p95 1.5초) 안인지.** 가장 많은 날의 전국과 시도 하나, 내 값, 개찰일 목록을 2절과 같은 횟수로 잰다.
- [ ] **개찰 전 공고에도 원천이 후보를 주는지.** `core.reserve_price_draw`에 개찰 예정 시각이 지나지 않은 개정본의 줄이 있는지 센다. 있어도 공개 시각은 그대로다
  (ADR 0134 결정 1과 5).
