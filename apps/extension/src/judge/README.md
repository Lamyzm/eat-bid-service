# judge 칸

공고번호 맞추기, 우리 값과 넣은 값 비교 같은 순수 규칙의 칸이다(ADR 0078 결정 3). eaT도 화면도 크롬 API도
모른다. 다른 칸을 import하지 않고 `@eatbid/contracts`·`@eatbid/domain`만 쓴다.

- `eat-page-state.ts`: eaT 페이지 쪽 스크립트가 꺼내 넘기는 상태 값의 모양과 받을 때의 확인. 페이지 안에도 실리므로 계약
  패키지를 부르지 않는다.
- `eat-page.ts`: 그 상태를 화면 종류·공고번호·로그인 업체·eaT 판정으로 읽는 규칙.
- `eat-amount.ts`: 입찰금액 칸 상태(칸 값·화면 글자·투찰률 표시·기초가격)를 읽는 규칙과 eaT와 같은 투찰률 셈.
- `amount-fill.ts`: 금액 넣기 단추를 켤지(ADR 0077 조건 2·5)와 넣은 뒤 다시 읽은 칸이 우리 값인지(조건 4).
- `server-facts.ts`: Server 응답을 계약 schema로 확인해 세션·등록 맞추기·공고 값 사실로 바꾸는 규칙.
- `panel-view.ts`: 무엇을 어떤 순서로 묻고 패널에 어떤 상태를 보일지, %·원·마감 표기.
- `notice-facts.ts`: 값 아래 공고 확인표(학교·공고명, 기초금액·마감·공고번호·하한율)에 끼울 사실과 그 표기(#982).
- `eat-page-messages.ts`: content script와 패널이 주고받는 메시지 이름(두 칸이 모두 judge만 부를 수 있어 여기 둔다).
