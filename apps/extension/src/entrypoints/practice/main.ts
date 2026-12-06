/** @module 책임: 연습 화면(가짜 eaT)의 입찰 단추가 눌린 횟수를 세어, 확장이 단추를 누르지 않음을 시험이 볼 수 있게 한다. */

// 확장 페이지는 MV3 CSP가 inline script를 막아 이 파일로 둔다. 연습 화면은 어느 칸도 부르지 않는다.
const presses = { count: 0 };
Object.defineProperty(window, 'fakeEatBidButtonPresses', { get: () => presses.count });
document.querySelector('[data-testid="fake-bid-button"]')?.addEventListener('click', () => {
  presses.count += 1;
});
