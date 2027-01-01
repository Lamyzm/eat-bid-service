# judge 칸

공고번호 맞추기, 우리 값과 넣은 값 비교 같은 순수 규칙의 칸이다(ADR 0078 결정 3). eaT도 화면도 크롬 API도
모른다. 다른 칸을 import하지 않고 `@eatbid/contracts`·`@eatbid/domain`만 쓴다.

- `eat-page-state.ts`: eaT 페이지 쪽 스크립트가 꺼내 넘기는 상태 값의 모양과 받을 때의 확인. 페이지 안에도 실리므로 계약
  패키지를 부르지 않는다.
- `eat-page.ts`: 그 상태를 화면 종류·공고번호·로그인 업체·eaT 판정으로 읽는 규칙.
- `eat-amount.ts`: 입찰금액 칸 상태(칸 값·화면 글자·투찰률 표시·기초가격)를 읽는 규칙과 eaT와 같은 투찰률 셈.
- `amount-fill.ts`: 금액 넣기 단추를 켤지(ADR 0077 조건 2·5)와 넣은 뒤 다시 읽은 칸이 우리 값인지(조건 4).
- `server-facts.ts`: Server 응답을 계약 schema로 확인해 세션·등록 맞추기·공고 값 사실로 바꾸는 규칙.
- `panel-facts.ts`: 모은 사실의 모양과 무엇을 어떤 순서로 물을지.
- `panel-body.ts`: 모은 사실에서 맨 위 판의 상태 하나를 고르는 규칙.
- `panel-view.ts`: 그 상태와 공고 사실, 지난 낙찰을 패널 한 장의 재료로 모으는 규칙.
- `notice-outcome.ts`: 이미 넣었거나 마감된 공고의 글과 숫자(내 값, 명단 나오기 전, 개찰 결과).
- `result-track.ts`: 개찰 결과 그림의 점 자리와 그 위 한 줄.
- `past-awards.ts`: 이 학교 지난 낙찰 다섯 건과, 추천이나 넣은 값에서 떨어진 만큼.
- `award-ruler.ts`: 그 다섯 건과 기준을 눈금자에 놓을 자리와 이름표가 겹치지 않게 벌리는 셈.
- `entered-firms.ts`: 이 공고에 넣은 내 사업장의 수와 이름.
- `recent-year.ts`: 지금 로그인한 사업장의 최근 1년 두 건수와 달마다의 건수.
- `today-notices.ts`: 공고를 열지 않은 화면의 오늘 넣을 공고 줄.
- `no-value.ts`: 값이 없는 까닭을 상태 사전의 표지로 옮기는 규칙.
- `value-gap.ts`·`value-format.ts`: 두 값의 차이와 %·원 표기.
- `notice-facts.ts`: 공고 머리(학교, 마감까지 남은 시간, 품목·하한율·기초금액)에 끼울 사실과 그 표기.
- `open-notice.ts`: 사이트에서 누른 공고를 어느 eaT 탭에서 열지, 그 탭에서 무엇을 할지와 주문의 모양(ADR 0143).
- `eat-page-messages.ts`: content script가 패널·background와 주고받는 메시지 이름(세 칸이 모두 judge만 부를 수 있어 여기 둔다).
