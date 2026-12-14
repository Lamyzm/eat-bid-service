---
id: PRODUCT-STATE-WORDS
status: draft
canonical_for: shared-state-copy-illustration-and-motion-dictionary
last_reviewed: 2026-12-14
review_trigger: new-state-code-or-illustration-set-change
---

# 상태 사전 — web·확장이 함께 쓰는 상태 글·그림·움직임 (초안)

404, 오류, 오프라인, 빈 목록, 불러오는 중, 확장의 값 없음까지 **사용자가 보는 모든 상태**를 한 사전에 둔다. 상태 코드 하나가 제목·설명·할 일·
그림·움직임을 정한다. 지금은 같은 뜻을 화면마다 다른 문장으로 쓰고(§5), `global-error`는 영어이며, 확장과 web이 값 없음 글을 각자 하드코딩한다.
값을 받는 조건은 [ADR 0089](../adr/0089-account-pass-gates-values.md), 낱말은 [`ui-words.md`](ui-words.md)가 소유한다.
시안: [운영 영역 시안 3판 ⑩ 고객 쪽·⑫ 상태 그림](https://claude.ai/artifact/Q7JefwxcAu4jnuCcyotGWN).

## 1. 결정

1. **사전은 공용 패키지 `packages/state-words`(`@eatbid/state-words`)에 둔다.** React·DOM을 모르는 순수 TypeScript다. web과 extension이
   같이 import한다. `packages/contracts`에 넣지 않는다 — 계약은 wire 모양의 권위이고, 화면 글은 바뀌는 까닭이 다르다(AGENTS 16).
2. **서버는 코드만 보낸다.** 글·그림은 응답에 싣지 않는다. 글을 고쳐도 서버 배포가 필요 없고, 옛 확장은 자기 사전의 글을 그린다.
3. **세부 이유 코드는 opt-in이다.** 값 응답은 옛 꼴을 그대로 두고, 새 확장이 `include=reason`을 보낼 때만 `reason`을 싣는다. **서버가 먼저
   배포된 뒤에 확장을 낸다** — 요청 query도 strict라 새 확장이 옛 서버에 `include=reason`을 보내면 400이다(ADR 0089 결정 7).
4. **문구는 "무슨 일인지 + 할 일" 두 줄까지다.** 제목은 무슨 일, 단추나 둘째 줄은 할 일. 변명·안심 문장(`잠시 뒤 다시 시도해 주세요`, `걱정하지
   마세요`)은 쓰지 않는다. 할 일이 없으면 둘째 줄을 비운다. 해요체, 단추는 명사형(ui-words).
5. **그림의 무게는 세 단이고, 같은 그림을 두 상태에 돌려 쓰지 않는다.**

   | 단 | 어디 | 그림 | 예 |
   |---|---|---|---|
   | 전체 화면 | web 라우트 전체 | 그 상태만의 큰 그림(움직일 수 있음) | 404 · 500 · 오프라인 · 점검 |
   | 화면 안 블록 | 카드·패널·빈 목록 | 중간 크기 그림 | 이용권 없음 · 계산 전 · 빈 목록 · 권한 없음 · 확장 패널 상태 |
   | 칸·줄 | 표 칸, 입력 아래, 토스트 | 작은 아이콘이나 색과 글 | 명단 읽기 실패 · 저장 실패 |

6. **그림 묶음은 G다**(시안 ⑫, §4). 2026-12-09 사용자: Lucide는 딱딱하다, 움직임이 있으면 좋겠다, 토스페이스도 같이 쓰자. 같은 날 정할 것을
   추천안대로 모두 정하면서 G로 정했다.
7. **화면 글 검사(`pnpm copy:lint`)가 이 패키지도 본다.** 검사 대상은 `apps/web/src`·`apps/extension/src`·`packages/state-words/src`다
   (#381). 사전에 없는 상태 글을 화면 파일에 새로 쓰면 리뷰가 사전으로 돌려보낸다.

## 2. 한 항목의 꼴

```ts
// 설명용 — 실제 타입은 packages/state-words/src(#381)가 소유한다.
interface StateEntry {
  code: StateCode;              // 'value.pass-waiting' 같은 점 이름
  audience: 'customer' | 'operator';
  weight: 'page' | 'block' | 'cell';
  label: string;                // 표 칸·칩에 들어가는 짧은 말(명사형)
  title: string;                // 무슨 일 — 한 문장(해요체)
  detail?: (facts) => string;   // 사실이 있을 때만 (만료일, 학교 이름, 하한율, 참조 번호)
  action?: { kind: 'retry' | 'sign-in' | 'open-site' | 'register' | 'go-home' | 'back' | 'contact'; label: string };
  help?: HelpAnchor;            // 표지 옆 `도움말` 링크가 갈 `/help` 글 anchor(ADR 0096 결정 3). 아래 §3.1 목록의 표지에만
  art: ArtKey;                  // 그림 열쇠. 그림 파일과의 대응은 web·확장이 각자(번들이 다르므로)
  motion: 'none' | 'once' | 'loop' | 'shake-twice';
  tone: 'neutral' | 'brand' | 'caution' | 'danger';
}
```

`tone`은 #240 토큰으로만 칠한다(neutral = `ink-3`·`press`, brand = `brand-strong`·`brand-weak`, caution, danger). 초록은 없다.

## 3. 상태 목록

### 3.1 고객이 보는 상태

| 코드 | 단 | 제목 | 둘째 줄(할 일 또는 사실) | 움직임 | 지금 |
|---|---|---|---|---|---|
| `page.not-found` | 전체 | 찾는 화면이 없어요 | 단추 `뒤로` · `결과로 가기` | 한 번 | "찾는 화면이 없어요", 큰 글자 404 |
| `page.failed` | 전체 | 문제가 생겼어요 | 단추 `다시 시도` · 참조 번호 | 흔들림 두 번 | `global-error` 영어 "Something went wrong" |
| `page.offline` | 전체 | 인터넷이 끊겼어요 | 다시 이어지면 저절로 사라짐 | 한 번 | 없음(5xx와 같은 문구) |
| `page.maintenance` | 전체 | 지금 점검 중이에요 | 끝나는 시각(있을 때) | 한 번 | 없음 |
| `page.sign-in` | 전체 | 로그인이 필요해요 | 단추 `Google로 로그인` | 없음 | 문구 없이 `/login`으로 보냄 |
| `block.read-failed` | 블록 | {무엇}을 불러오지 못했어요 | 단추 `다시 시도` | 흔들림 두 번 | 세 모양(단추·"새로고침해 주세요"·없음)이 섞임 |
| `block.forbidden` | 블록 | 이 계정으로는 볼 수 없어요 | 단추 `다른 계정으로 로그인` | 한 번 | "이 화면을 볼 권한이 없어요" 등 셋 |
| `block.empty.*` | 블록 | 화면마다 한 줄(`이번 달 개찰된 공고가 아직 없어요`) | 할 일이 있을 때만 | 한 번 | EmptyState 문구가 화면마다 |
| `block.no-business` | 블록 | 등록한 사업장이 없어요 | 단추 `사업장 등록` | 한 번 | 같은 블록이 다섯 화면에 복제 |
| `loading` | 블록·칸 | 불러오는 중이에요 | — | 계속(10초 넘으면 `read-failed`) | "불러오는 중"·"…중이에요"·skeleton 이름 없음 |
| `value.pass-waiting` | 블록 | 이용권 없음 | 입금 계좌 · 입금자명 · 문의 번호(라벨과 값만, 설명 문장 없음) | 한 번 | 확장 옛 표지(`outside-pass`) |
| `value.pass-ended` | 블록 | 이용권 만료 | `만료일 12-01` + 입금 계좌 · 입금자명 · 문의 번호 | 한 번 | 없음 |
| `value.pass-ending` | 칸 | 12-15 만료 | `연장 문의` + 연락처 + 입금 계좌(값 아래 칩, 만료일 7일 안) | 없음 | 없음 |
| `value.not-yet` | 블록 | 아직 계산 전이에요 | 학교 이름 | 한 번 | 확장 옛 표지(`not-computed`) |
| `value.not-offered` | 블록 | 이 공고는 값을 드리지 않아요 | 학교 이름 · `하한율 88%` | 한 번 | 없음 |
| `business.checking` | 블록 | 이 사업장은 확인 중이에요 | `담당자가 연락드릴게요` | 한 번 | 없음 |
| `business.checking-some` | 칸 | 사업장 N곳은 확인 중이에요 | 상호 목록(`청솔푸드 · 2번 사업장` — 상호가 없으면 값 칸과 같은 `N번 사업장`) · `담당자가 연락드릴게요` | 없음 | 없음(아는 지역 목록만 그리고 빠진 사업장을 말하지 않음) |
| `business.other-owner` | 블록 | 이 사업장 값은 다른 계정에서 받고 있어요 | 연락처 | 한 번 | 없음 |
| `firm.unobserved` | 블록 | 이 사업자번호의 투찰 기록을 아직 못 찾았어요 | 단추 `번호 다시 넣기` + 연락처 | 한 번 | web `개찰 기록 미연결` |
| `school.first-auction` | 칸 | 이 학교 첫 공고예요 | 짧은 말 `첫 공고` · 아래 같은 지역·같은 품목 층이 이어짐 | 없음 | 없음(학교 층 자리를 비워 둠) |
| `eatbid.sign-in` | 블록 | eatbid 로그인이 필요해요 | 단추 `eatbid 로그인` | 없음 | 단추만 |
| `eatbid.setup` | 블록 | 사이트에서 처음 설정을 해 주세요 | 단추 `사이트에서 처음 설정` | 없음 | 단추만 |
| `eatbid.forbidden` | 블록 | 이 계정으로는 값을 볼 수 없어요 | 단추 `사이트에서 로그아웃` | 한 번 | "이 계정은 아직 값을 볼 수 없어요" |
| `business.unregistered` | 블록 | 등록 안 된 사업장이에요 | 사업자번호 + 단추 `사이트에서 사업장 등록` | 한 번 | "등록 안 됨" |
| `eat.sign-in` | 블록 | eaT에 로그인해 주세요 | — | 없음 | "eaT 로그인 안 됨" |
| `eat.open-detail` | 블록 | eaT 공고 상세를 열어 주세요 | — | 없음 | "eaT 공고 아님"·"공고 상세 아님" 둘 |
| `cell.read-failed` | 칸 | {무엇}을 불러오지 못했어요 | `다시 시도` 글 단추 | 없음 | 화면마다 |
| `cell.save-failed` | 칸 | 저장하지 못했어요 | `다시 시도` | 없음 | "…못했습니다. 잠시 뒤…" 등 |
| `cell.sign-out-failed` | 칸 | 로그아웃하지 못했어요 | — | 없음 | 계정 메뉴·`block.forbidden` 단추가 각자 쓴 글 |
| `cell.sign-out-unconfirmed` | 칸 | 로그아웃을 확인하지 못했어요 | `새로고침해 주세요` | 없음 | 계정 메뉴가 직접 쓴 "…확인하지 못했어요. 새로고침해 주세요." |
| `intake.collecting` | 칸 | 수집 중 · {시작 시각} 시작 | 짧은 말 `수집 중`(오늘 수집 머리만 띄움) | 없음 | 없음 |
| `intake.late` | 칸 | {N}분째 새 수집 없음 | 짧은 말 `수집 늦음`(위험 빨강 한 단) · 새 창 `eaT에서 확인` | 없음 | 없음 |
| `intake.unknown` | 칸 | 마지막 수집 – | 목록은 그대로 둠 | 없음 | 없음 |

- 이용권이 없는 고객은 `value.pass-waiting`(`이용권 없음`, 받은 적 없음)과 `value.pass-ended`(`이용권 만료`)로 갈린다. `입금 확인 전`은 쓰지 않는다 —
  입금해야 한다는 것도 이용권이 없다는 것도 말해 주지 못한다(2026-12-09 사용자 결정, #423). `이용권 없음` 아래에는 설명 문장을 두지 않는다.
- 확장 `forbidden`(HTTP 403, 세션·소유 문제)은 이용권 상태와 합치지 않는다. 합치면 이용권 있는 고객에게 이용권 글이 뜬다.
- 확장 패널 머리는 **사업장 상호와 로그인한 본인 메일**(가리지 않음)이다. 운영자가 붙인 고객 이름은 보이지 않는다. 2026-12-09 사고는
  "어느 계정으로 로그인했나"를 몰라 생겼다.
- `value.not-yet`에는 다시 볼 시각을 적지 않는다. 시각의 원천이 없다(ADR 0089 결정 7). 문의 줄도 두지 않는다 — 아침마다 전화를 부르지 않게.
- `value.pass-ending`은 값이 있을 때 값과 넣기 단추 **아래**에 붙는 칩이다. 넣기 단추와 다투지 않게 한다.
- **연락처 줄**(`contact`)은 운영 설정의 운영자 전화번호를 글로 보이고, 휴대폰에서는 누르면 전화다. 번호가 비어 있으면 줄을 그리지 않는다.
  확장 PC 패널은 번호를 글로 크게 보인다(PC에는 누르면 전화가 없다).
- **입금 계좌 줄**(`bank`)은 운영 설정의 은행·계좌번호·예금주를 한 줄로 보인다(`농협 000-0000-0000-00 · 예금주 eatbid`). 비어 있으면 그리지 않고,
  금액은 적지 않는다. 자리는 `value.pass-waiting`·`value.pass-ended`·`value.pass-ending`뿐이다. 해지·환불한 고객도 `value.pass-ended`라 같다.
  계좌 줄 아래에 `입금자명 청솔푸드`(그 계정의 업체명)를 라벨과 값으로 둔다(#417).
- 값 종류 `학습 값` / `계산식 값`은 **운영 화면에만** 적는다(사용자 결정 H를 2026-12-09에 운영 화면 한정으로 고침, #417).
  고객 화면(웹·확장)에는 방법 이름을 내지 않는다. 값의 근거는 `도움말`에 쉬운 말로만 적고, `…으로 했다면` 같은 가정 답은 쓰지 않는다.
- 이용권이 없는 계정의 사이트는 `내 계정`만 열린다(사용자 결정 F). 다른 메뉴는 그리지 않으므로 그 화면의 상태 글이 따로 없다.
- `page.not-found`의 `뒤로`는 돌아갈 기록이 없으면(새 탭·공유 링크로 바로 들어옴) 그리지 않는다. 남는 단추는 `결과로 가기` 하나다.
- 429·5xx·시간 초과는 지금처럼 하나로 묶되, 오프라인(`navigator.onLine` 거짓)은 따로 가른다.
- **도움말 anchor**(`help`, ADR 0096 결정 3, #700): 값이 안 뜬 까닭을 고객이 스스로 풀 수 있는 표지에만 공개 도움말 `/help`의 글 하나를 잇는다.
  anchor 이름은 표지 코드의 점을 하이픈으로 바꾼 것(`value.not-offered` → `/help#value-not-offered`)이고 글 제목은 표지 글 그대로다.
  제목이 사실에 따라 바뀌는 두 표지는 고정 제목을 `/help`(#706)가 정한다(`value.pass-ending`은 ui-words의 `만료 7일 전`).
  web 표지와 확장 패널이 같은 이름으로 링크하고 `/help`가 같은 이름으로 글 id를 단다. 잇지 않는 표지는 셋이다: 화면 고장·불러오기(`page.*`·`cell.*`·
  `block.read-failed`·`loading`), 단추 하나로 풀리는 표지(`block.forbidden`의 `다른 계정으로 로그인`·`block.no-business`의 `사업장 등록`),
  값이 이미 뜬 안내(`school.first-auction`)·빈 목록(`block.empty.*`).
  잇는 표지: `value.pass-waiting` · `value.pass-ended` · `value.pass-ending` · `value.not-yet` · `value.not-offered` · `business.checking` ·
  `business.checking-some` · `business.other-owner` · `business.unregistered` · `firm.unobserved` · `eatbid.sign-in` · `eatbid.setup` ·
  `eatbid.forbidden` · `eat.sign-in` · `eat.open-detail`.

### 3.2 운영자만 보는 원인 코드와 고객 말의 짝

고객에게는 §3.1의 상태로 보이고, 운영 화면의 사업장 줄·`값 확인`에서 이 코드의 운영자 글이 보인다([`admin-area.md`](admin-area.md) §6.4).
같은 사실을 고객에게는 할 일로, 운영자에게는 막힌 곳으로 말한다.

| 원인 코드 | 운영자 글 | 고객에게 | 운영자 할 일 |
|---|---|---|---|
| `pass.waiting` | 이용권 없음(이력 없음) | `value.pass-waiting` | 이용권 발급 |
| `pass.ended` | 이용권 만료 · 만료일 | `value.pass-ended` | 연장 또는 이용권 발급 |
| `pass.ending` | 만료 7일 전 · 만료일 | 값 + `value.pass-ending` 칩 | 연장 |
| `firm.unobserved` | 투찰 기록에서 아직 못 찾음(명단에 한 번도 없는 번호) | `firm.unobserved` | 번호 확인 |
| `area.unset` | 지역 정하지 않음(지난 12달 투찰도 운영자가 정한 지역도 없음) | `business.checking`(모든 사업장) · `business.checking-some`(일부) | 지역 정하기 |
| `firm.ambiguous` | eaT 업체가 둘 | `business.checking` | 업체 확정 |
| `owner.undecided` | 같은 번호 · 고객 N(연결 계정 정하기 전, 새로 등록한 쪽) | `business.checking` | 연결 계정 정하기(ADR 0089 결정 3) |
| `owner.other` | 연결 계정 · 고객 N | `business.other-owner` | 잘못이면 `연결 바꾸기` |
| `auction.floor-88` | 하한율 88% 공고 | `value.not-offered` | — |
| `auction.not-collected` | 공고 수집 전 · 마감 지남 | `value.not-yet` | — |
| `value.pending` | 값 없음(기초금액 없음 · 시장 회차 부족) | `value.not-yet` | — |
| `value.learned` | 학습 값 · 계산 시각 | 값 | — |
| `value.formula` | 계산식 값(학습 업체가 아님 · 다음 계산부터 학습 값 · 투찰 기록 적음) | 값 | 필요하면 `학습 업체로 정하기` |
| `check.failed` | 판정 실패 | `page.failed`·`block.read-failed` + 참조 번호 | 서버 기록 확인 |

- `value.formula`의 세 갈래는 build 기록의 계산한 업체 집합과 학습 기억이 모자라 건너뛴 업체 집합에서 가른다(ADR 0089 결정 6).
- 같은 번호의 연결 계정 쪽 고객에게는 아무것도 보이지 않는다. 누가 같은 번호를 넣었다는 사실을 드러내지 않는다.
- **넣을 지역(`area.unset`, #482).** 넣을 공고는 사업장마다 지난 12달 투찰의 eaT 참가제한지역, 없으면 운영자가 정한 지역으로 고른다(ADR 0089 기록 #419).
  투찰 기록이 없는 사업자도 가입을 받으므로(#502 결정 4) 둘 다 없는 사업장은 운영자 할 일이다 — 운영 화면 `할 일`의 `지역 정할 사업장` 묶음과
  고객 화면 `넣을 지역` 판에서 정한다. 지역은 고객에게 고르게 하지 않는다. 지난 투찰이 생기면 그 지역이 앞서고 운영자 지역은 쓰지 않는다.
  - 넣을 공고 화면에서는 모든 사업장이 지역 모름이면 번호가 명단에 있든 없든 `business.checking`이다. 처음 들어오는 업체를 `firm.unobserved`
    (`번호 다시 넣기`)로 막지 않는다. 번호 오타는 운영자가 연락하며 `번호 확인`으로 잡는다. 성적·하한선처럼 지난 투찰이 재료인 화면은 그대로
    `firm.unobserved`다.
  - 일부만 지역 모름이면 아는 지역 목록을 그리고 그 위에 `business.checking-some` 한 줄을 둔다. 모르는 사업장 몫을 다른 지역으로 넓혀 채우지 않는다.

## 4. 그림 후보 (2026-12-09 실측, 시안 ⑦)

| 후보 | 라이선스·조건 | 한 상태당 크기(실측) | 움직임 | 확장에 |
|---|---|---|---|---|
| A Tabler(지금 web) + CSS | MIT | 0.3~0.5KB SVG | CSS(돌기·흔들기·한 번) | 맞음 |
| B Phosphor Duotone + CSS | MIT | 0.5~1KB SVG | CSS | 맞음 |
| C Fluent Emoji 3D 정지 + CSS | MIT, 고지문 동봉 | 256px PNG 34~52KB, 64px로 줄이면 수 KB | CSS 한 번 | 맞음(64px) |
| D Fluent Emoji Animated | MIT(microsoft/fluentui-emoji-animated 공식 자산만, Teams 추출 묶음 금지) | 원본 APNG 1.36~3.35MB, 128px WebP로 줄여 160~297KB | 그림 자체 | 무거움 — 안 씀 |
| E Noto Animated Emoji(Lottie) | **CC BY 4.0 — 출처 표기 의무** | JSON 30~87KB + 재생기 `lottie_light` 약 40KB(gzip, 한 번) | 그림 자체 | 재생기 때문에 안 씀 |
| F 토스페이스 | 토스 라이선스: 출처 표시("토스팀에서 제공한 토스페이스") 필수, 번들 때 저작권 안내·라이선스 전문 동봉, 변형·2차적저작물·소스코드 변환 금지, 포맷 변경도 수정본, 3D는 쓰지 않음 | 그 글자가 든 공식 woff2 조각 0.76~1.37MB를 통째로 | 움직이지 않음 | 무거움 — 안 씀 |

- 토스페이스는 공식 `dist`에 woff2가 있고(우리가 변환하지 않음), 릴리스에 SVG 묶음(`TossFace-Svg.zip`)도 있다. 공식 woff2를 그대로 싣고 우리가
  쓰는 `@font-face`만 새로 쓴다. 글리프를 뽑아 SVG·PNG로 바꾸거나 일부만 남기는 subset은 하지 않는다(수정본). 글자를 담은 요소를 CSS로
  움직이는 것은 글리프 변형이 아니라 배치라고 볼 수 있지만 원문에 언급이 없어 **움직이지 않는다.**
- Fluent 움직이는 그림은 한 장이 수백 KB라 전체 화면 상태에서만, 그 상태가 될 때 불러온다(`loading="lazy"`가 아니라 상태 진입 때 `src`를 준다).
- unDraw·Storyset·LottieFiles·IconScout는 보조 후보다. 그림체가 제각각이라 한 사전으로 묶기 어렵고, 묶음 재배포·출처 표기 조건이 각자다.
- **추천(G, 최종은 사용자):** 전체 화면은 D(Fluent 움직임, 상태 진입 때 불러옴), 블록과 확장은 C(Fluent 3D 정지 64px + CSS 한 번), 글 안의
  한 글자 그림은 F(토스페이스, 정적, 출처 표시), 칸·줄은 A(Tabler, 지금 web 그대로). 근거: 한 계열(Fluent)이 단마다 무게만 바꿔 이어지고,
  확장 번들에 재생기·큰 그림이 들어가지 않으며, 지금 web 아이콘을 갈아엎지 않는다. 토스페이스는 web에서만 쓰고 확장에는 넣지 않는다(조각 하나가 1MB 안팎).

## 5. 움직임 원칙(제안)

- 불러오는 중은 계속 돈다. 10초가 넘으면 실패 상태로 바뀐다.
- 전체 화면 상태는 들어올 때 한 번 재생하고 마지막 장면에서 멈춘다.
- 블록 상태는 나타날 때 0.6초 한 번.
- 오류는 흔들림 두 번까지. 오류 화면에서 계속 흔들지 않는다.
- OS의 움직임 줄이기(`prefers-reduced-motion`) 설정은 따르지 않는다(사장님 결정 2026-12-12, #863). 첫 장면은 움직이는 그림을 받기 전까지만 보인다.
- 그림은 꾸밈이라 대체 글을 비우고(`alt=""`·`aria-hidden`), 제목이 뜻을 말한다. 상태 변화는 `role="status"`, 실패는 `role="alert"`.
- GIF는 쓰지 않는다.

## 6. 지금 코드의 상태 — 갈라진 곳 (2026-12-09 전수 조사)

- `apps/web/src/app/global-error.tsx`만 영어다("Something went wrong", "Try again").
- 읽기 실패 문장이 세 모양이다: 단추 `다시 시도` / "…잠시 뒤 새로고침해 주세요."(단추 없음) / 문장만. 어미도 `~어요`와 `~습니다`가 섞인다(시장 자리·설정).
- 권한 없음 문구가 셋이다(`이 화면을 볼 권한이 없어요`, `운영자만 볼 수 있는 화면입니다`, 확장 `이 계정은 아직 값을 볼 수 없어요`). today·review·floor에는 403 분기가 없다.
- 오프라인·점검 화면이 없다. 5xx·끊김·시간 초과가 같은 문구다. 화면을 연 채 세션이 끝나면 토스트 `처리하지 못했어요.`만 보인다.
- `privacy`, `(auth)/login`, `(auth)/setup`에 `error.tsx`·`not-found.tsx`가 없다.
- web 값 없음 이유가 열 가지 문장(`work-board.ts`)이고 확장은 옛 표지 둘(`outside-pass`·`not-computed`)이다. 옛 표지 글은 없는 말이라 ADR과 상관없이 바로 지운다.
- `등록한 사업장이 없어요.` 블록과 `개찰 기록 미연결` 문장이 네다섯 화면에 복제돼 있다.
- 상태 그림은 404 큰 글자와 돌림 아이콘뿐이다.

## 7. 정한 것과 남은 것

- **더할 상태(2026-12-14, PDR-0032·ADR 0121).** 수집 즉시 반영의 `intake.collecting`(수집 중)·`intake.late`(수집 늦음, 위험 빨강 한 단)·`intake.unknown`(마지막 수집 –)은
  L2(#918)가 §3.1 표와 사전에 더했다. `intake.late`의 N은 서버가 판정한 시각 − 마지막 발행 회차 끝이고, 끝난 회차가 한 번도 없으면 `새 수집 없음`이다.
  L1 계약 주석의 초안 문구 `N분째 끝난 회차 없음`은 `회차`가 사장님 화면에 쓰지 않는 말(ui-words)이라 `N분째 새 수집 없음`으로 바꿨다.
  보통(`fresh`)은 상태가 아니라 `마지막 수집 N분 전` 글이라 사전에 두지 않는다. 화면 갈래 `area.too-few`(공고 50건 미만 `–`)는 구현 조각 A1이 사전과 같은 변경에서 더한다.
  `page.maintenance`·`page.sign-in`은 사전에 글이 이미 있고 화면에서 쓰는 곳이 없다 — 구현 조각 S2가 잇는다.

2026-12-09 사용자가 정할 것을 추천안대로 모두 정했다(ADR 0089 결정 기록).

1. 그림 묶음은 G다(§4, 시안 ⑫).
2. `value.not-offered`를 따로 둔다(사용자 결정 E2). 기다려도 안 오는 값을 "계산 전"이라고 하면 거짓이라서다.
3. 연락처는 운영자 전화번호다(사용자 결정 D). 운영 설정에서 넣고 비어 있으면 그리지 않는다. 카카오톡 채널·메일은 쓰지 않는다.

4. 입금 계좌를 `이용권 없음`·만료·만료 7일 전 상태에 보인다(같은 날 사용자 결정, #410). 계좌는 운영 설정에서 오고, 금액은 요금이 정해질 때까지
   보이지 않는다.
5. 같은 날 뒤이어 정함(#417): 계좌 아래 `입금자명 <업체명>`, 해지·환불 뒤에도 만료와 같은 계좌 자리, 값 종류 라벨은 운영 화면에만(결정 H 고침).
6. 표지마다 도움말 anchor를 둔다(2026-12-11, #700, ADR 0096 결정 3·PDR-0017). 잇는 표지와 이름 규칙은 §3.1 끝 목록이 소유한다.
