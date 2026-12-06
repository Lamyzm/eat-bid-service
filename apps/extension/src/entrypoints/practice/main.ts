/**
 * @module 책임: 연습 화면(가짜 eaT)의 입찰 단추가 눌린 횟수를 세고, 주소 값으로 로그인 업체·공고번호 글자를 바꿔 확장 시험이 여러 eaT
 * 상태를 흉내 내게 한다.
 */

// 확장 페이지는 MV3 CSP가 inline script를 막아 이 파일로 둔다. 연습 화면은 어느 칸도 부르지 않는다.
const presses = { count: 0 };
Object.defineProperty(window, 'fakeEatBidButtonPresses', { get: () => presses.count });
document.querySelector('[data-testid="fake-bid-button"]')?.addEventListener('click', () => {
  presses.count += 1;
});

// 주소 값이 없으면 화면에 적힌 기본값을 둔다. none은 그 칸을 지운다(eaT에 로그인 안 함, 공고 상세가 아님).
const params = new URLSearchParams(location.search);
for (const [name, testId] of [['bidNo', 'fake-bid-number'], ['firm', 'fake-login-firm'], ['brno', 'fake-login-brno']] as const) {
  const value = params.get(name);
  const node = document.querySelector(`[data-testid="${testId}"]`);
  if (value === null || node === null) continue;
  if (value === 'none') node.remove();
  else node.textContent = value;
}
