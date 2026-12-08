---
id: PRODUCT-STATE-WORDS
status: draft
canonical_for: shared-state-copy-illustration-and-motion-dictionary
last_reviewed: 2026-12-09
review_trigger: new-state-code-or-illustration-set-change
---

# 상태 사전 — web·확장이 함께 쓰는 상태 글·그림·움직임 (초안)

404, 오류, 오프라인, 빈 목록, 불러오는 중, 확장의 값 없음까지 **사용자가 보는 모든 상태**를 한 사전에 둔다. 상태 코드 하나가 제목·설명·할 일·
그림·움직임을 정한다. 지금은 같은 뜻을 화면마다 다른 문장으로 쓰고(§5), `global-error`는 영어이며, 확장과 web이 값 없음 글을 각자 하드코딩한다.
값을 받는 조건은 [ADR 0089](../adr/0089-account-pass-gates-values.md), 낱말은 [`ui-words.md`](ui-words.md)가 소유한다.
시안: [운영 영역 시안 ⑥·⑦](https://claude.ai/artifact/Q7JefwxcAu4jnuCcyotGWN).

## 1. 결정

1. **사전은 공용 패키지 `packages/state-words`(`@eatbid/state-words`)에 둔다.** React·DOM을 모르는 순수 TypeScript다. web과 extension이
   같이 import한다. `packages/contracts`에 넣지 않는다 — 계약은 wire 모양의 권위이고, 화면 글은 바뀌는 까닭이 다르다(AGENTS 16).
2. **서버는 코드만 보낸다.** 글·그림은 응답에 싣지 않는다. 글을 고쳐도 서버 배포가 필요 없고, 옛 확장은 자기 사전의 글을 그린다.
3. **세부 이유 코드는 opt-in이다.** 값 응답은 옛 꼴을 그대로 두고, 새 확장이 `include=reason`을 보낼 때만 `reason`을 싣는다. **서버가 먼저
   배포된 뒤에 확장을 낸다** — 요청 query도 strict라 새 확장이 옛 서버에 `include=reason`을 보내면 400이다(ADR 0089 결정 6).
4. **문구는 "무슨 일인지 + 할 일" 두 줄까지다.** 제목은 무슨 일, 단추나 둘째 줄은 할 일. 변명·안심 문장(`잠시 뒤 다시 시도해 주세요`, `걱정하지
   마세요`)은 쓰지 않는다. 할 일이 없으면 둘째 줄을 비운다. 해요체, 단추는 명사형(ui-words).
5. **그림의 무게는 세 단이고, 같은 그림을 두 상태에 돌려 쓰지 않는다.**

   | 단 | 어디 | 그림 | 예 |
   |---|---|---|---|
   | 전체 화면 | web 라우트 전체 | 그 상태만의 큰 그림(움직일 수 있음) | 404 · 500 · 오프라인 · 점검 |
   | 화면 안 블록 | 카드·패널·빈 목록 | 중간 크기 그림 | 이용권 없음 · 계산 전 · 빈 목록 · 권한 없음 · 확장 패널 상태 |
   | 칸·줄 | 표 칸, 입력 아래, 토스트 | 작은 아이콘이나 색과 글 | 명단 읽기 실패 · 저장 실패 |

6. **그림 묶음은 사용자가 고른다**(시안 ⑦, §4). 2026-12-09 사용자: Lucide는 딱딱하다, 움직임이 있으면 좋겠다, 토스페이스도 같이 쓰자.
7. **화면 글 검사(`pnpm copy:lint`)가 이 패키지도 본다.** 지금 검사 대상은 `apps/web/src`와 `apps/extension/src`뿐이라 검사 대상에
   `packages/state-words/src`를 더한다. 사전에 없는 상태 글을 화면 파일에 새로 쓰면 리뷰가 사전으로 돌려보낸다.

## 2. 한 항목의 꼴

```ts
// 설명용 — 실제 타입은 구현 issue가 정한다.
interface StateEntry {
  code: StateCode;              // 'value.no-pass' 같은 점 이름
  audience: 'customer' | 'operator';
  weight: 'page' | 'block' | 'cell';
  label: string;                // 표 칸·칩에 들어가는 짧은 말(명사형)
  title: string;                // 무슨 일 — 한 문장(해요체)
  detail?: (facts) => string;   // 사실이 있을 때만 (다시 볼 시각, 끝난 날, 참조 번호)
  action?: { kind: 'retry' | 'sign-in' | 'open-site' | 'register' | 'go-home' | 'back' | 'contact'; label: string };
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
| `page.failed` | 전체 | 잠깐 문제가 생겼어요 | 단추 `다시 시도` · 참조 번호 | 흔들림 두 번 | `global-error` 영어 "Something went wrong" |
| `page.offline` | 전체 | 인터넷이 끊겼어요 | 다시 이어지면 저절로 사라짐 | 한 번 | 없음(5xx와 같은 문구) |
| `page.maintenance` | 전체 | 지금 고치는 중이에요 | 끝나는 시각(있을 때) | 한 번 | 없음 |
| `page.sign-in` | 전체 | 로그인이 필요해요 | 단추 `Google로 로그인` | 없음 | 문구 없이 `/login`으로 보냄 |
| `block.read-failed` | 블록 | {무엇}을 불러오지 못했어요 | 단추 `다시 시도` | 흔들림 두 번 | 세 모양(단추·"새로고침해 주세요"·없음)이 섞임 |
| `block.forbidden` | 블록 | 이 계정으로는 볼 수 없어요 | 단추 `다른 계정으로 로그인` | 한 번 | "이 화면을 볼 권한이 없어요" 등 셋 |
| `block.empty.*` | 블록 | 화면마다 한 줄(`이번 달 개찰된 공고가 아직 없어요`) | 할 일이 있을 때만 | 한 번 | EmptyState 문구가 화면마다 |
| `block.no-business` | 블록 | 등록한 사업장이 없어요 | 단추 `사업장 등록` | 한 번 | 같은 블록이 다섯 화면에 복제 |
| `loading` | 블록·칸 | 불러오는 중이에요 | — | 계속(10초 넘으면 `read-failed`) | "불러오는 중"·"…중이에요"·skeleton 이름 없음 |
| `value.no-pass` | 블록 | 이용권이 없어요 | 단추 `문의하기`(도착지 정할 것) | 한 번 | 확장 옛 표지(`outside-pass`) |
| `value.pass-ended` | 블록 | 이용권이 끝났어요 | `12월 1일에 끝났어요` | 한 번 | 없음(리뷰가 더함) |
| `value.pass-ending` | 칸 | 이용권 N일 뒤 끝나요 | — (값 카드 안 칩) | 없음 | 없음 |
| `value.not-yet` | 블록 | 아직 계산 전이에요 | `오늘 19:00에 다시 볼 수 있어요` | 한 번 | 확장 `계산 안 됨` |
| `value.not-offered` | 블록 | 이 공고는 값을 내지 않아요 | — | 한 번 | 없음 — **정할 것 2** |
| `eatbid.sign-in` | 블록 | eatbid 로그인이 필요해요 | 단추 `eatbid 로그인` | 없음 | 단추만 |
| `eatbid.setup` | 블록 | 사이트에서 처음 설정을 해 주세요 | 단추 `사이트에서 처음 설정` | 없음 | 단추만 |
| `eatbid.forbidden` | 블록 | 이 계정으로는 값을 볼 수 없어요 | 단추 `사이트에서 로그아웃` | 한 번 | "이 계정은 아직 값을 볼 수 없어요" |
| `business.unregistered` | 블록 | 등록 안 된 사업장이에요 | 사업자번호 + 단추 `사이트에서 사업장 신청` | 한 번 | "등록 안 됨" |
| `eat.sign-in` | 블록 | eaT에 로그인해 주세요 | — | 없음 | "eaT 로그인 안 됨" |
| `eat.open-detail` | 블록 | eaT 공고 상세를 열어 주세요 | — | 없음 | "eaT 공고 아님"·"공고 상세 아님" 둘 |
| `cell.read-failed` | 칸 | {무엇}을 불러오지 못했어요 | `다시 시도` 글 단추 | 없음 | 화면마다 |
| `cell.save-failed` | 칸 | 저장하지 못했어요 | `다시 시도` | 없음 | "…못했습니다. 잠시 뒤…" 등 |

- 확장 `forbidden`(HTTP 403, 세션·소유 문제)은 `value.no-pass`와 합치지 않는다. 합치면 이용권 있는 고객에게 "이용권이 없어요"가 뜬다.
- 확장 패널 머리에는 **로그인한 eatbid 계정**을 늘 보인다(2026-12-09 사고가 "어느 계정인가"를 몰라 생겼다).
- `value.not-yet`의 다시 볼 시각은 값 build 예약 시각이다. 그 시각이 공고 마감보다 늦으면 시각을 비운다.
- 429·5xx·시간 초과는 지금처럼 하나로 묶되, 오프라인(`navigator.onLine` 거짓)은 따로 가른다.

### 3.2 운영자만 보는 원인 코드

고객에게는 §3.1의 값 없음 상태로 보이고, 운영 화면의 사업장 줄·`값 확인`에서 이 코드가 보인다.

| 원인 코드 | 운영자 글 | 고객에게 | 운영자 할 일 |
|---|---|---|---|
| `pass.none` | 이용권 없음 | value.no-pass | 이용권 주기 |
| `pass.not-started` | 이용권 시작 전(시작일) | value.no-pass | — |
| `pass.ended` | 이용권 끝남(끝난 날) | value.pass-ended | 늘리기 |
| `pass.ended-early` | 이용권 끝냄(끝낸 날) | value.pass-ended | — |
| `firm.unlinked` | eaT 업체 연결 없음(명단에 한 번도 없는 번호) | value.not-yet | 사업자번호 확인 |
| `firm.ambiguous` | 한 번호가 업체 여럿을 가리킴 | value.not-yet | 업체 확정 |
| `firm.shared` | 다른 이용권 고객에도 있는 번호 | value.no-pass | 한쪽 정하기(ADR 0089 결정 3) |
| `auction.floor-88` | 하한율 88% 공고 | value.not-offered(정할 것 2) | — |
| `auction.not-collected` | 공고 수집 전 · 마감 지남 | value.not-yet | — |
| `value.pending` | 값 계산 전(다음 계산 시각) | value.not-yet + 시각 | — |
| `check.failed` | 판정 실패 | page/block failed + 참조 번호 | 서버 기록 확인 |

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
- `prefers-reduced-motion`이면 첫 장면(정지 그림)을 보이고 재생기를 부르지 않는다.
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

## 7. 정할 것

1. 그림 묶음(§4, 시안 ⑦) — 추천 G.
2. `value.not-offered`를 셋째 고객 상태로 둘지(두 리뷰가 "기다려도 안 오는 값을 '계산 전'이라고 하면 거짓"이라고 지적).
3. `문의하기` 도착지(카카오톡 채널 / 전화 / 메일). 정하기 전에는 단추를 그리지 않는다.
