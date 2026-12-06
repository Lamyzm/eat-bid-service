# eat-adapter 칸

eaT를 아는 유일한 칸이다(ADR 0078 결정 3). 공고번호·금액 칸 찾기, 사용자 세션에서 상세 조회(`DO_EFT_YN=N`만),
응답 해석이 여기 들어온다. eaT 화면이 바뀌면 여기만 고친다.

- 다른 칸 중 `judge`만 import할 수 있다.
- 입찰 단추를 누르거나 eaT 저장 주소(`saveEftPrc*`)를 부르는 코드는 두지 않는다(ADR 0077). 빌드 산출물 금지 검사가
  막는다(`scripts/forbidden-scan.mjs`).
- `read-nexacro.ts`가 읽는 자리 표를 소유한다(2026-12-06 로그인 eaT 실측). eaT 페이지 쪽(MAIN world)에서 돈다.
- `page-bridge.ts`(페이지 쪽)는 그 값을 물으면 답하고 바뀌면 `postMessage`로 알린다. `panel-link.ts`(격리 쪽)는 받은 값을
  judge로 읽기로 바꿔 들고 있다가 패널의 읽기 요청에 답한다. 둘 사이 메시지 모양은 `eat-state-channel.ts`.
- 페이지 쪽 코드는 값을 읽기만 한다. 폼 함수·`set_*`·`transaction`을 부르지 않는다(`transaction`은 금지 검사도 막는다).
  금액 칸 채우기는 #271이 들인다.
