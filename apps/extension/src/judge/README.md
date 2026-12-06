# judge 칸

공고번호 맞추기, 우리 값과 넣은 값 비교 같은 순수 규칙의 칸이다(ADR 0078 결정 3). eaT도 화면도 크롬 API도
모른다. 다른 칸을 import하지 않고 `@eatbid/contracts`·`@eatbid/domain`만 쓴다.

- `eat-page.ts`: eaT에서 읽은 공고번호·로그인 업체의 모양과 화면 글자를 그 모양으로 맞추는 규칙.
- `server-facts.ts`: Server 응답을 계약 schema로 확인해 세션·등록 맞추기·공고 값 사실로 바꾸는 규칙.
- `panel-view.ts`: 무엇을 어떤 순서로 묻고 패널에 어떤 상태를 보일지, %·원·마감 표기.
- `eat-page-messages.ts`: content script와 패널이 주고받는 메시지 이름(두 칸이 모두 judge만 부를 수 있어 여기 둔다).
