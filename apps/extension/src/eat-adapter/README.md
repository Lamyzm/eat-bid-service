# eat-adapter 칸

eaT를 아는 유일한 칸이다(ADR 0078 결정 3). 공고번호·금액 칸 찾기, 사용자 세션에서 상세 조회(`DO_EFT_YN=N`만),
응답 해석이 여기 들어온다. eaT 화면이 바뀌면 여기만 고친다.

- 다른 칸 중 `judge`만 import할 수 있다.
- 입찰 단추를 누르거나 eaT 저장 주소(`saveEftPrc*`)를 부르는 코드는 두지 않는다(ADR 0077). 빌드 산출물 금지 검사가
  막는다(`scripts/forbidden-scan.mjs`).
- `read-nexacro.ts`가 읽는 자리 표를 소유한다(2026-12-06 로그인 eaT 실측). eaT 페이지 쪽(MAIN world)에서 돈다.
- `page-bridge.ts`(페이지 쪽)는 그 값을 물으면 답하고 바뀌면 `postMessage`로 알린다. `panel-link.ts`(격리 쪽)는 받은 값을
  judge로 읽기로 바꿔 들고 있다가 패널의 읽기 요청에 답한다. 둘 사이 메시지 모양은 `eat-state-channel.ts`.
- 페이지 쪽 코드는 아래 둘을 빼면 값을 읽기만 한다. `transaction`은 부르지 않는다(금지 검사도 막는다).
- 입력칸에 쓰는 곳은 `fill-amount.ts` 하나다. 사용자가 패널에서 누른 부탁 하나에 입찰금액 칸 하나의 `setFocus`·`set_value`와 숫자
  키 `keyup` 하나만 한다. 넣기 직전에 화면·공고번호·eaT 판정·단가계약 여부·칸 상태를 다시 확인한다(ADR 0077, #271).
- eaT에 그리는 것은 공고 상세에서 패널을 여는 단추 하나다(ADR 0155). `panel-door.ts`가 언제 보일지를, `panel-door-view.ts`가 모양과 자리를 정한다. 값이나 안내는
  여기 그리지 않는다.
- eaT의 창을 다루는 곳은 `open-notice.ts` 하나다. 사이트에서 누른 공고의 상세를 eaT의 창 열기 함수 `gfn_newMdi`로 연다. 셋째 인자는 언제나
  `false`이고, 다른 공고가 열려 있으면 부르지 않는다(ADR 0143 결정 3). 주문은 background → `notice-link.ts`(격리 쪽) → `page-bridge.ts`(페이지 쪽)로 온다.
