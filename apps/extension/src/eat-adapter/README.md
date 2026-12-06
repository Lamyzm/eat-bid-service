# eat-adapter 칸

eaT를 아는 유일한 칸이다(ADR 0078 결정 3). 공고번호·금액 칸 찾기, 사용자 세션에서 상세 조회(`DO_EFT_YN=N`만),
응답 해석이 여기 들어온다. eaT 화면이 바뀌면 여기만 고친다.

- 다른 칸 중 `judge`만 import할 수 있다.
- 입찰 단추를 누르거나 eaT 저장 주소(`saveEftPrc*`)를 부르는 코드는 두지 않는다(ADR 0077). 빌드 산출물 금지 검사가
  막는다(`scripts/forbidden-scan.mjs`).
- `read-page.ts`가 읽는 자리 표를 소유한다. 공고번호-차수 자리는 확인했고, 로그인 업체 자리는 아직 추정이다(확장 README의
  "아직 확인하지 못한 것").
- `watch-page.ts`는 화면 글자가 바뀌면 알리고, `panel-link.ts`는 패널의 읽기 요청에 답한다. 금액 칸 채우기는 #271이 들인다.
